import test from 'node:test';
import assert from 'node:assert/strict';
import {stageVertexData} from '../js/solo-3d-stage.mjs';
import {createSoloSoftwareStage,projectSoftwareMesh,SOFTWARE_SPRITE_LIMIT,SOFTWARE_FRAME_INTERVAL,quantizedSoftwarePilotPose,SOFTWARE_ROTATION_STEP} from '../js/solo-3d-software.mjs';
const card={id:'双隆角ヴァルト',rarity:'R',species:'rhinoceros-beetle'};
const foe={id:'小型テントウ',rarity:'N',species:'ladybird'};
test('software projection uses finite depth-sorted 3D vertices with opposite facing and no art assets',()=>{
 const geometry=stageVertexData(card),left=projectSoftwareMesh(geometry,1),right=projectSoftwareMesh(geometry,-1);
 assert.equal(left.length,geometry.length/30);assert.equal(right.length,left.length);
 assert.ok(left.every((t,i)=>t.xy.every(Number.isFinite)&&Number.isFinite(t.depth)&&(i===0||left[i-1].depth>=t.depth)));
 assert.notDeepEqual(left.slice(0,10),right.slice(0,10));assert.match(left[0].fill,/^rgb\(/);
});
test('software stage is bounded, animates and releases all canvases without persistent idle work',()=>{
 const original={document:globalThis.document,performance:globalThis.performance,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 let now=0,id=0,draws=0,peakCanvases=0;const jobs=new Map(),canvases=[];
 const ctx={beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},ellipse(){},save(){},restore(){},translate(){},rotate(){},scale(){},clearRect(){draws++;},drawImage(){}};
 try{
  globalThis.performance={now:()=>now};globalThis.document={hidden:false,createElement:()=>{
   let w=0,h=0;const track=()=>{peakCanvases=Math.max(peakCanvases,canvases.filter(c=>c.width>0&&c.height>0).length);};
   const c={get width(){return w;},set width(v){w=v;track();},get height(){return h;},set height(v){h=v;track();},setAttribute(){},getContext:t=>t==='2d'?ctx:null};
   canvases.push(c);return c;
  }};
  globalThis.requestAnimationFrame=fn=>{jobs.set(++id,fn);return id};globalThis.cancelAnimationFrame=id=>jobs.delete(id);
  const step=ms=>{now+=ms;for(const [i,f] of [...jobs])if(jobs.delete(i))f(now);};
  const scene=createSoloSoftwareStage({player:card,cpu:foe});assert.ok(scene);assert.equal(scene.engine,'software');assert.equal(jobs.size,0);
  const beforePlay=draws;scene.present('play',null,900,true);assert.equal(draws,beforePlay,'no detached software raster');assert.equal(jobs.size,0);
  assert.equal(scene.refresh(),true);assert.equal(draws,beforePlay+1,'one attached software raster');assert.equal(jobs.size,1);
  for(let i=0;i<6;i++)step(SOFTWARE_FRAME_INTERVAL);assert.equal(jobs.size,0);
  const before=draws;scene.present('impact',{outcome:1,skillUsed:true},900);for(let i=0;i<10;i++)step(100);assert.equal(jobs.size,0);assert.ok(draws-before<=10);assert.ok(scene.metrics().spriteCount<=SOFTWARE_SPRITE_LIMIT);
  scene.present('impact',{outcome:-1,skillUsed:true},900);step(100);scene.pause();const stopped=draws;step(900);assert.equal(draws,stopped);assert.equal(jobs.size,0);scene.resume();assert.equal(jobs.size,1);
  scene.present('result','player');scene.present('result','cpu');
  for(const outcome of [1,-1]){scene.present('impact',{outcome,skillUsed:true,knockout:true},900);for(let i=0;i<10;i++)step(100);}
  assert.equal(peakCanvases,SOFTWARE_SPRITE_LIMIT+1,'only the visible canvas plus bounded cached sprites may allocate pixels');
  scene.dispose();assert.equal(jobs.size,0);assert.equal(scene.metrics().spriteCount,0);assert.ok(canvases.every(c=>c.width===0&&c.height===0));
 }finally{for(const[k,v] of Object.entries(original)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
test('software renderer unavailable ultimately returns null without throwing',()=>{
 const original=globalThis.document;try{globalThis.document={createElement:()=>({setAttribute(){},getContext:()=>null})};assert.equal(createSoloSoftwareStage({player:card,cpu:foe}),null);}finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});

test('reference-style pilot material keeps amber shell and dark chitin distinct without changing geometry',()=>{
 const kamui=stageVertexData({id:'神威クワガタ'}),volne=stageVertexData({id:'嵐峰角ヴォルネ'});
 const a=projectSoftwareMesh(kamui,1,-.23,1),b=projectSoftwareMesh(volne,-1,.23,2);
 const original=projectSoftwareMesh(kamui,1,-.23);
 assert.equal(a.length,original.length);
 for(let i=0;i<a.length;i++){assert.deepEqual(a[i].xy,original[i].xy);assert.equal(a[i].depth,original[i].depth);}
 const rgb=t=>t.fill.match(/\d+/g).map(Number);
 assert.ok(a.some(t=>{const [r,g,b]=rgb(t);return r>100&&r>g*1.2&&g>b*1.3;}),'amber chitin');
 assert.ok(b.every(t=>{const [r,g,b]=rgb(t);return b<=r+2;}),'Volne dark natural pigment, not baked purple light');
 assert.notDeepEqual(a.map(t=>t.fill),original.map(t=>t.fill));
});

test('software art pilot pitch changes projected depth as well as screen coordinates',()=>{
 const geometry=stageVertexData({id:'神威クワガタ'}),flat=projectSoftwareMesh(geometry,1,-.23,1),tilted=projectSoftwareMesh(geometry,1,-.23,1,.30);
 assert.equal(tilted.length,flat.length);
 assert.ok(tilted.every(t=>t.xy.every(Number.isFinite)&&Number.isFinite(t.depth)));
 assert.notDeepEqual(tilted.map(t=>t.depth),flat.map(t=>t.depth));
 assert.notDeepEqual(tilted.map(t=>t.xy),flat.map(t=>t.xy));
});

test('satin cuticle pigment responds to local mesostructure only on pilot IDs',()=>{
 const triangle=(x,y,z)=>[x,y,z,0,0,1,.14,.09,.04,.96,x+.01,y,z,0,0,1,.14,.09,.04,.96,x,y+.01,z,0,0,1,.14,.09,.04,.96];
 const data=Float32Array.from(Array.from({length:15},(_,i)=>triangle(.08+i*.012,-.40+i*.008,.35)).flat());
 const ordinary=projectSoftwareMesh(data),a=projectSoftwareMesh(data,1,0,1),b=projectSoftwareMesh(data,1,0,2);
 assert.equal(new Set(ordinary.map(v=>v.fill)).size,1);
 assert.ok(new Set(a.map(v=>v.fill)).size>=5);
 assert.ok(new Set(b.map(v=>v.fill)).size>=5);
 assert.notDeepEqual(a.map(v=>v.fill),b.map(v=>v.fill));
 for(const p of [a,b])for(let i=0;i<p.length;i++){
  assert.deepEqual(p[i].xy,ordinary[i].xy);
  assert.equal(p[i].depth,ordinary[i].depth);
  const rgb=p[i].fill.match(/\d+/g).map(Number);
  assert.ok(rgb.every(v=>v>=0&&v<=255)&&rgb[0]>=rgb[2]);
 }
});

test('software pilot angles reuse visually close cache keys without changing model pose',()=>{
 const a={pose:'strike',tilt:.122,yaw:.230,roll:.011,scale:1},b={...a,tilt:.128,yaw:.232,roll:.015};
 const qa=quantizedSoftwarePilotPose(a),qb=quantizedSoftwarePilotPose(b);
 assert.deepEqual(qa,qb,'small variations share stable pose key');
 assert.equal(qa.pose,a.pose);assert.equal(qa.scale,a.scale);
 for(let i=0;i<129;i++){
  const tilt=-.6+i*.01,yaw=-.4+i*.00625,roll=-.32+i*.005;
  const q=quantizedSoftwarePilotPose({...a,tilt,yaw,roll});
  assert.ok(Math.abs(q.tilt-tilt)<=.030001);
  assert.ok(Math.abs(q.yaw-yaw)<=SOFTWARE_ROTATION_STEP/2+1e-6);
  assert.ok(Math.abs(q.roll-roll)<=SOFTWARE_ROTATION_STEP/2+1e-6);
 }
 const geometry=stageVertexData({id:'神威クワガタ'}),projected=projectSoftwareMesh(geometry,1,qa.yaw,1,qa.tilt,qa.roll);
 assert.equal(projected.length,geometry.length/30);assert.ok(projected.every(p=>p.xy.every(Number.isFinite)&&Number.isFinite(p.depth)));
});

test('authored software scene releases cached XYZ support together with sprites',()=>{
 const original=globalThis.document;
 const ctx={beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},ellipse(){},save(){},restore(){},translate(){},rotate(){},scale(){},clearRect(){},drawImage(){}};
 try{
  globalThis.document={hidden:false,createElement:()=>({width:0,height:0,setAttribute(){},getContext:()=>ctx})};
  const scene=createSoloSoftwareStage({player:{id:'神威クワガタ'},cpu:{id:'嵐峰角ヴォルネ'},reducedMotion:true});
  assert.ok(scene);assert.equal(scene.metrics().pilotSupport.builds,2);
  assert.ok(scene.metrics().pilotSupport.bytes>0&&scene.metrics().spriteCount===2);
  scene.dispose();assert.equal(scene.metrics().pilotSupport.bytes,0);assert.equal(scene.metrics().pilotSupport.count,0);assert.equal(scene.metrics().spriteCount,0);
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original}
});

test('pilot cuticle reflection varies with view angle without changing geometry or producing cold glow',()=>{
 const tri=[.14,-.28,.38,0,.6,.8,.14,.09,.04,.96,.15,-.28,.38,0,.6,.8,.14,.09,.04,.96,.14,-.27,.38,0,.6,.8,.14,.09,.04,.96];
 const data=Float32Array.from(tri),colors=new Set();
 for(const angle of [-.45,0,.45]){
   const [pilot]=projectSoftwareMesh(data,1,angle,2,angle/3);
   const [normal]=projectSoftwareMesh(data,1,angle,0,angle/3);
   assert.deepEqual(pilot.xy,normal.xy);assert.equal(pilot.depth,normal.depth);
   const [r,g,b]=pilot.fill.match(/\d+/g).map(Number);
   assert.ok(r>=g&&g>=b&&r<135);
   colors.add(pilot.fill);
 }
 assert.ok(colors.size>1);
});
