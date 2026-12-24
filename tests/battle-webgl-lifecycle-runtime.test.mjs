import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattleModel} from '../js/battle-webgl-model.mjs';
import {createSolo3dStage,STAGE_GPU_MESH_BYTES,STAGE_MESH_LIMIT} from '../js/solo-3d-stage.mjs';
const card={id:'双隆角ヴァルト',species:'rhinoceros-beetle',rarity:'R'};
function fixture({compile=true,link=true,program=true,buffer=true,failAttribute=false,failUploadAt=0}={}){
 let draws=0,contexts=0,disposed=0,seq=0,now=0,lost=false,uploads=0;const jobs=new Map(),listeners=new Map(),docListeners=new Map(),buffers=new Set(),shaders=new Set(),programs=new Set();
 const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,DEPTH_TEST:5,CULL_FACE:6,BLEND:7,SRC_ALPHA:8,ONE_MINUS_SRC_ALPHA:9,ARRAY_BUFFER:10,STATIC_DRAW:11,FLOAT:12,TRIANGLES:13,COLOR_BUFFER_BIT:16,DEPTH_BUFFER_BIT:32,
  createShader:()=>{const x={};shaders.add(x);return x},shaderSource(){},compileShader(){},getShaderParameter:()=>typeof compile==='function'?compile():compile,deleteShader(x){shaders.delete(x)},createProgram:()=>{if(!program)return null;const x={};programs.add(x);return x},attachShader(){},linkProgram(){},getProgramParameter:()=>link,useProgram(){},enable(){},disable(){},blendFunc(){},depthMask(){},
  getAttribLocation:()=>{if(failAttribute)throw Error('attribute');return 1},getUniformLocation:()=>1,createBuffer(){if(!buffer)return null;const x={};buffers.add(x);return x},deleteBuffer(x){buffers.delete(x)},bindBuffer(){},bufferData(){if(++uploads===failUploadAt)throw Error('fixture upload');},enableVertexAttribArray(){},vertexAttribPointer(){},viewport(){},clearColor(){},clear(){},uniformMatrix4fv(){},uniformMatrix3fv(){},uniform3f(){},uniform1f(){},drawArrays(){draws++},deleteProgram(x){programs.delete(x)},isContextLost:()=>lost,getExtension:()=>({loseContext(){disposed++}})};
 const canvas={setAttribute(){},getContext(){contexts++;return gl},addEventListener(k,cb){listeners.set(k,cb)},dispatchEvent(e){listeners.get(e.type)?.(e)}};
 const old={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,performance:globalThis.performance};
 globalThis.document={hidden:false,createElement:()=>canvas,addEventListener(k,cb){docListeners.set(k,cb)},removeEventListener(k,cb){if(docListeners.get(k)===cb)docListeners.delete(k)}};globalThis.requestAnimationFrame=fn=>{jobs.set(++seq,fn);return seq};globalThis.cancelAnimationFrame=id=>jobs.delete(id);
 Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
 return {jobs,buffers,shaders,programs,docListeners,visibility(hidden){document.hidden=hidden;docListeners.get('visibilitychange')?.()},draws:()=>draws,contexts:()=>contexts,disposed:()=>disposed,lose:()=>{lost=true},advance(ms){now+=ms;for(const [id,cb] of [...jobs]){jobs.delete(id);cb(now)}},restore(){for(const [k,v] of Object.entries(old)){if(v===undefined)delete globalThis[k];else Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v})}}};
}
test('retained WebGL model does not run an idle RAF; animation terminates and disposes GPU resources',()=>{
 const f=fixture();
 try{
  const model=createBattleModel(card,'player');assert.ok(model);assert.equal(f.jobs.size,0);
  model.animateAction('toss',700);assert.equal(f.jobs.size,1);f.advance(350);assert.equal(f.jobs.size,1);f.advance(350);assert.equal(f.jobs.size,0);
  model.dispose();model.dispose();assert.equal(f.buffers.size,0);assert.equal(f.programs.size,0);assert.equal(f.disposed(),1);
 }finally{f.restore()}
});
test('shader compilation failure rejects WebGL without leaving shaders/buffers/context active',()=>{
 const f=fixture({compile:false});
 try{assert.equal(createBattleModel(card,'player'),null);assert.equal(f.shaders.size,0);assert.equal(f.buffers.size,0);assert.equal(f.disposed(),1);}finally{f.restore()}
});
test('formal stage survives background re-render without fallback and resumes the same action',()=>{
 const f=fixture();let fallback=0;
 try{
  const stage=createSolo3dStage({player:card,cpu:{...card,id:'相手'},onFallback:()=>fallback++});assert.ok(stage);
  const event={outcome:1,skillUsed:true};stage.present('impact',event,900);f.advance(200);assert.equal(f.jobs.size,1);
  document.hidden=true;stage.pause();const before=f.draws();f.advance(9000);
  assert.equal(stage.present('impact',event,900),true);assert.equal(stage.refresh(),true);assert.equal(f.draws(),before);assert.equal(fallback,0);
  document.hidden=false;assert.equal(stage.resume(),true);assert.equal(f.jobs.size,1);f.advance(700);assert.equal(f.jobs.size,0);
  f.lose();assert.equal(stage.present('play'),false);assert.equal(fallback,1);assert.equal(f.buffers.size,0);
 }finally{f.restore()}
});

test('retained model redraws on foreground, stops hidden RAF and removes visibility listener',()=>{
 const f=fixture();try{const model=createBattleModel(card,'player');assert.ok(model);assert.equal(f.docListeners.size,1);
 model.animateAction('toss',700);f.visibility(true);assert.equal(f.jobs.size,0);const draws=f.draws();f.advance(100);assert.equal(f.draws(),draws);
 f.visibility(false);assert.ok(f.draws()>draws);assert.equal(f.jobs.size,1);f.advance(700);assert.equal(f.jobs.size,0);
 model.dispose();assert.equal(f.docListeners.size,0);f.visibility(false);assert.equal(f.jobs.size,0);
 }finally{f.restore()}
});
test('retained WebGL releases every resource on partial initialization failures',()=>{
 let calls=0;
 for(const options of [{compile:()=>++calls===1},{link:false},{program:false},{buffer:false},{failAttribute:true}]){
  const f=fixture(options);try{
   assert.equal(createBattleModel(card,'player'),null);assert.equal(f.shaders.size,0);assert.equal(f.buffers.size,0);assert.equal(f.programs.size,0);assert.equal(f.docListeners.size,0);assert.equal(f.disposed(),1);
  }finally{f.restore()}
 }
});

test('formal 3D enforces a 30fps motion budget and bounded GPU vertex bytes per match',()=>{
 const f=fixture();try{
  const player={id:'試験トンボ',species:'dragonfly',rarity:'SSR'},cpu={id:'試験チョウ',species:'butterfly',rarity:'SR'};
  const stage=createSolo3dStage({player,cpu,assist:{id:'アルバセラフ',species:'butterfly',rarity:'LR'}});assert.ok(stage);
  const initial=stage.metrics();assert.equal(initial.drawFrames,1);assert.equal(initial.frameScheduled,false);
  for(let turn=0;turn<3;turn++){
   const before=stage.metrics().drawFrames;stage.present('impact',{outcome:turn%2?2:1,skillUsed:true,knockout:turn===2},1000);
   for(let i=0;i<60;i++)f.advance(1000/60);
   f.advance(1);
   const after=stage.metrics();assert.ok(after.drawFrames-before<=33,after.drawFrames-before);
   assert.ok(after.meshBytes<=STAGE_GPU_MESH_BYTES);assert.ok(after.peakMeshBytes<=STAGE_GPU_MESH_BYTES);
   assert.ok(after.meshCount<=STAGE_MESH_LIMIT);assert.equal(f.jobs.size,0);
   const idleBefore=stage.metrics().drawFrames;stage.present('play');assert.equal(f.jobs.size,1);
   for(let i=0;i<7;i++)f.advance(100);assert.equal(f.jobs.size,0);
   assert.ok(stage.metrics().drawFrames-idleBefore<=9,'brief idle pulse stays within 10fps budget');
  }
  stage.dispose();assert.equal(stage.metrics().meshBytes,0);assert.equal(f.buffers.size,0);assert.equal(f.jobs.size,0);
 }finally{f.restore()}
});
test('formal 3D partially failed GPU upload cleans up and invokes fallback once',()=>{
 const f=fixture({failUploadAt:2});let fallback=0;
 try{assert.equal(createSolo3dStage({player:card,cpu:card,onFallback:()=>fallback++}),null);
 assert.equal(fallback,1);assert.equal(f.buffers.size,0);assert.equal(f.programs.size,0);assert.equal(f.jobs.size,0);
 }finally{f.restore()}
});
