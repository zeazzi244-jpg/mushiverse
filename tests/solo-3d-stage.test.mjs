import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {modelFamily,soloAnatomy,MODEL_FAMILIES} from '../js/solo-insect-geometry.mjs';
import {insectSpecies} from '../js/battle-insect-mesh.mjs';
import {MODEL_PALETTES,modelPalette} from '../js/solo-model-palettes.mjs';
import {pilotCuticleColor,pilotOcclusion,pilotAtlasData,pilotAtlasIdentity} from '../js/solo-pilot-cuticle.mjs';
import {authoredPilotInfo,authoredPilotVertexData,authoredPilotIndexedData,authoredPilotHighInfo} from '../js/solo-sculpt-pilots.mjs';
import {stageVertexData,solo3dPose,groundedPilotPose,createPilotSupportCache,PILOT_SUPPORT_BYTES,PILOT_SUPPORT_LIMIT,createSolo3dStage,resolveSoloModelCard,soloModelScale,CONTACT_POINT,STAGE_VIEW_SCALE,STAGE_CAMERA_Z,STAGE_CAMERA_Y,STAGE_GROUND_OFFSET,STAGE_CANVAS_WIDTH,STAGE_CANVAS_HEIGHT} from '../js/solo-3d-stage.mjs';
const beetle={id:'双隆角ヴァルト',rarity:'R',species:'rhinoceros-beetle'};
test('all 400 named insects have unique finite real vertex data, without mutating the catalogue',()=>{
 const window={};const context={window,URL,document:{baseURI:'https://test.invalid/index.html'}};
 for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js'])
  runInNewContext(readFileSync(new URL('../js/'+file,import.meta.url),'utf8'),context);
 const rows=[...window.mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards];
 assert.equal(rows.length,400);assert.equal(Object.keys(MODEL_PALETTES).length,400);assert.equal(new Set(rows.map(row=>row.id)).size,400);assert.equal(new Set(rows.map(row=>row.name)).size,400);const hashes=new Set(),counts={};
 for(const row of rows){
  const original=Object.freeze({id:row.name,rarity:row.rarity,species:insectSpecies({id:row.name},window)});
  const card=resolveSoloModelCard(original,window);assert.equal(card.catalogueId,row.id);assert.equal(card.id,row.name);const palette=modelPalette(card);assert.ok(palette?.base.every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&palette?.accent.length===3,row.id+' art palette');assert.ok(soloModelScale(card)>=.60&&soloModelScale(card)<=1.065);assert.equal(original.id,row.name);assert.equal(resolveSoloModelCard({id:row.id,rarity:row.rarity},window).catalogueId,row.id);if(row.legacyName)assert.equal(resolveSoloModelCard({id:row.legacyName,rarity:row.rarity},window).catalogueId,row.id);
  assert.ok(card.species,row.name);const family=modelFamily(card);counts[family]=(counts[family]||0)+1;const data=stageVertexData(card);
  assert.ok(data.length>300&&data.length%30===0&&data.every(Number.isFinite),row.name);
  assert.ok(data.byteLength<1024*1024,'per-insect vertex bytes budget: '+row.name);
  hashes.add(createHash('sha256').update(Buffer.from(data.buffer)).digest('hex'));
  // Each identity can enter the real attack and KO phases, not just idle.
  for(const pose of ['strike','knockout']){const animated=stageVertexData(card,pose);assert.ok(animated.length>300&&animated.length%30===0&&animated.every(Number.isFinite)&&animated.byteLength<1024*1024,row.id+' '+pose);}
  const event={outcome:1,skillUsed:true,knockout:true};assert.ok(solo3dPose('player','impact',event,CONTACT_POINT,card).x>solo3dPose('player','ready',null,0,card).x);assert.equal(solo3dPose('cpu','impact',event,1,card).pose,'knockout');
 }
 assert.equal(hashes.size,400);assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),400);assert.equal(counts.generic??0,0,"all known catalogue identities use an art-reviewed family");console.log("400 catalogue geometry families:",JSON.stringify(counts));
});
test('four card-art reviewed colors and fantasy shape overrides remain distinct and do not alter battle rarity',()=>{
 assert.deepEqual(modelPalette({id:'神威クワガタ'}).base,[.20,.10,.34]);assert.deepEqual(modelPalette({id:'神威クワガタ'}).accent,[.87,.65,.22]);
 assert.deepEqual(modelPalette({id:'黒皇クワガタ'}).base,[.10,.08,.16]);assert.deepEqual(modelPalette({id:'葉刻カディル'}).accent,[.52,.15,.24]);
 assert.equal(modelFamily({id:'嵐峰角ヴォルネ',species:'rhinoceros-beetle'}),'stag','card shows paired branched mandibles');
});
test('real model-space charge, horn lift and KO land; the companion does not become a fighter',()=>{
 const hit={outcome:1,skillUsed:false,knockout:false};
 const p0=solo3dPose('player','impact',hit,0,beetle),p1=solo3dPose('player','impact',hit,CONTACT_POINT,beetle);
 assert.equal(p0.facing,1);assert.ok(p1.x>p0.x);
 const c0=solo3dPose('cpu','impact',hit,0,beetle),c1=solo3dPose('cpu','impact',hit,.71,beetle);
 assert.equal(c0.facing,-1);assert.ok(c1.x>c0.x&&c1.z>c0.z);
 const heavy=solo3dPose('cpu','impact',{...hit,skillUsed:true},.71,beetle);assert.ok(heavy.z>c1.z);
 const ko=solo3dPose('cpu','result','player',1,beetle);assert.equal(ko.pose,'knockout');
 assert.equal(solo3dPose('player','result','player',1,beetle).pose,'victory');
 const assist=solo3dPose('assist','impact',hit,.5,beetle);
 assert.deepEqual(assist,solo3dPose('assist','ready',null,0,beetle));assert.ok(assist.scale<.4);
});
test('insect family body sizes differ without changing combat stats or pose role',()=>{
 const small={id:'小型',species:'ladybird',rarity:'SSR'},large={id:'大型',species:'rhinoceros-beetle',rarity:'N'};
 assert.ok(soloModelScale(small)<soloModelScale(large));assert.ok(soloModelScale(small)>=.6);assert.ok(soloModelScale(large)<=1.065);
 assert.equal(soloModelScale(small),soloModelScale({...small,rarity:'N'}));
 assert.equal(solo3dPose('player','ready',null,1,large).scale,soloModelScale(large));assert.equal(solo3dPose('assist','ready',null,1,large).scale,.28);
});
test('idle stance briefly tilts then returns to grounded position',()=>{
 const start=solo3dPose('player','play',null,0,beetle),middle=solo3dPose('player','play',null,.25,beetle),end=solo3dPose('player','play',null,1,beetle);
 assert.notEqual(middle.tilt,start.tilt);assert.deepEqual(start,end);assert.equal(middle.z,0);
});
test('unavailable WebGL returns null without an exception or changes to combat state',()=>{
 const original=globalThis.document;
 try{globalThis.document={createElement:()=>({setAttribute(){},getContext:()=>null})};
  assert.equal(createSolo3dStage({player:beetle,cpu:beetle}),null);
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original}
});
test('finite rendering uses one canvas, bounded mesh cache, depth, and disposes on close',()=>{
 const original={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 let live=new Set(),draws=0,disposed=0,queued=new Map(),id=0;
 const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,DEPTH_TEST:5,CULL_FACE:6,BLEND:7,SRC_ALPHA:8,ONE_MINUS_SRC_ALPHA:9,ARRAY_BUFFER:7,STATIC_DRAW:8,FLOAT:9,TRIANGLES:10,COLOR_BUFFER_BIT:16,DEPTH_BUFFER_BIT:32,
  createShader:()=>({}),shaderSource(){},compileShader(){},getShaderParameter:()=>true,deleteShader(){},createProgram:()=>({}),attachShader(){},linkProgram(){},getProgramParameter:()=>true,useProgram(){},enable(n){assert.ok(n===5||n===7);},disable(){},blendFunc(){},depthMask(){},
  getAttribLocation:()=>1,getUniformLocation:()=>1,createBuffer(){const b={};live.add(b);return b;},deleteBuffer(b){live.delete(b)},bindBuffer(){},bufferData(){},enableVertexAttribArray(){},vertexAttribPointer(){},
  viewport(){},clearColor(){},clear(){},uniform3f(){},uniform1f(){},drawArrays(){draws++},deleteProgram(){disposed++}};
 try{
  globalThis.document={hidden:false,createElement:()=>({setAttribute(){},getContext:()=>gl,addEventListener(){}})};
  globalThis.requestAnimationFrame=fn=>{queued.set(++id,fn);return id};globalThis.cancelAnimationFrame=n=>queued.delete(n);
  const stage=createSolo3dStage({player:beetle,cpu:{...beetle,id:'対戦相手'},assist:{id:'アルバセラフ',rarity:'LR',species:'butterfly'}});
  assert.ok(stage);assert.equal(draws,5);assert.equal(queued.size,0,'no idle RAF');
  const before=stage.metrics().drawFrames;
  stage.present('impact',{outcome:1,skillUsed:true},720,true);
  assert.equal(stage.metrics().drawFrames,before,'deferred phase must not draw into the detached canvas');
  assert.equal(queued.size,0,'wait for the attached refresh before scheduling');
  assert.equal(stage.refresh(),true);assert.equal(stage.metrics().drawFrames,before+1,'one draw after reattachment');assert.equal(queued.size,1);assert.ok(live.size<=9);
  stage.pause();assert.equal(queued.size,0);stage.resume();assert.equal(queued.size,1,'resume continues the interrupted action');
  stage.dispose();assert.equal(live.size,0);assert.equal(disposed,1);assert.equal(queued.size,0);assert.equal(stage.canvas.width,0);assert.equal(stage.canvas.height,0);
 }finally{for(const [k,v] of Object.entries(original)){if(v===undefined)delete globalThis[k];else globalThis[k]=v}}
});
test('formal mount returns before creating the legacy dialog or installing team observers',()=>{
 const src=readFileSync(new URL('../js/card-battle.js',import.meta.url),'utf8');
 assert.match(src,/if\(singleOnly\)\{mountSoloEntry\(entry,species,readCards,locale\);return;\}\s*const dialog/);
});

test('solo entry builds only owned fighters and never calls the legacy deck pool',()=>{
 const src=readFileSync(new URL('../js/card-battle.js',import.meta.url),'utf8');
 const solo=src.slice(src.indexOf('function mountSoloEntry'),src.indexOf('function mount(anchor'));
 assert.doesNotMatch(solo,/pool\(|restoreDeck|selectDeck|hpStage/);
 assert.match(solo,/owned.has\(name\)&&tiers.includes\(rarity\)/);
 assert.match(solo,/unique.delete\(seraph\)/);
});

test('representative species-specific geometry has ground-reaching legs, distinctive heads and articulated poses',()=>{
 const samples=['stag','rhino','mantis','dragonfly','butterfly','moth','bee','cicada','grasshopper','longhorn','ladybird','beetle','waterstrider','waterbug'];
 const digests=new Set();
 for(const species of samples){
  const card={id:'fixture-'+species,species,rarity:'R'};
  assert.ok(MODEL_FAMILIES.includes(modelFamily(card)));
  const faces=soloAnatomy(card,'idle');assert.ok(faces.length>500);
  const zs=faces.flatMap(([a,b,c])=>[a[2],b[2],c[2]]);
  assert.ok(Math.min(...zs)<.03,species+' grounded');
  const idle=stageVertexData(card,'idle'),strike=stageVertexData(card,'strike');
  assert.ok(idle.every(Number.isFinite)&&strike.every(Number.isFinite));
  const hash=arr=>createHash('sha256').update(Buffer.from(arr.buffer)).digest('hex');
  digests.add(hash(idle));assert.notEqual(hash(idle),hash(strike),species+' articulated strike');
 }
 assert.equal(digests.size,samples.length);
});
test('launch, impact, landing and reset have bounded finite poses; KO stays down',()=>{
 const hit={outcome:1,skillUsed:true,knockout:false};
 const p=solo3dPose('cpu','impact',hit,.66,beetle);
 assert.ok(p.z>.15);assert.equal(solo3dPose('cpu','impact',hit,.87,beetle).pose,'landing');
 const reset=solo3dPose('cpu','impact',hit,1,beetle);
 assert.ok(Math.abs(reset.x-solo3dPose('cpu','ready',null,0,beetle).x)<1e-6);assert.equal(reset.z,0);assert.equal(reset.pose,'idle');
 const ko=solo3dPose('cpu','impact',{...hit,knockout:true},1,beetle);
 assert.deepEqual(ko,solo3dPose('cpu','result','player',1,beetle));
});

test('pilot beetles use separate sculpted carapaces, serrated jaw silhouettes and high-metal cuticle, under the mobile byte budget',()=>{
 const kamui={id:'神威クワガタ',catalogueId:'AI-093',rarity:'SSR'},volne={id:'嵐峰角ヴォルネ',catalogueId:'mv-classic-094',rarity:'SSR'};
 const shape=card=>soloAnatomy(card,'idle');
 const a=shape(kamui),b=shape(volne);
 assert.ok(a.length>6500&&b.length>6500);
 assert.ok(a.length*120<1024*1024&&b.length*120<1024*1024);
 assert.ok(a.some(f=>f[3]===44&&f[4]>=.9),'Kamui gold engraved edges');
 assert.ok(b.some(f=>f[3]===286&&f[4]>=.9),'Volne cool lilac blade edge');
 assert.ok(b.some(f=>f[3]===28&&f[4]<.45),'Volne dark thoracic setae');
 const vertices=faces=>faces.flatMap(f=>f.slice(0,3));
 const aa=vertices(a),bb=vertices(b);
 assert.ok(Math.max(...bb.map(p=>p[2]))>Math.max(...aa.map(p=>p[2]))+.09,'Volne higher branching jaws');
 assert.ok(aa.some(p=>p[2]<.01)&&bb.some(p=>p[2]<.01),'both claws reach soil');
 assert.ok(soloModelScale(volne)>soloModelScale(kamui));
 for(const card of [kamui,volne]){
   const idle=stageVertexData(card),strike=stageVertexData(card,'strike');
   assert.notDeepEqual(idle,strike);
   assert.ok(strike.byteLength<1024*1024);
 }
});

test('the authored pilot shell pigments retain distinct mapped source-art variation without texturing other cards',()=>{
 const base=[.18,.055,.33],kamui={id:'神威クワガタ'},volne={id:'嵐峰角ヴォルネ'};
 const pigments=card=>new Set(Array.from({length:16},(_,i)=>pilotCuticleColor(card,[(i%4-1.5)*.07,-.13-Math.floor(i/4)*.17,.48],card===kamui?271:282,.96,base).map(v=>Math.round(v*255)).join(',')));
 assert.ok(pigments(kamui).size>10&&pigments(volne).size>10);
 assert.notDeepEqual([...pigments(kamui)],[...pigments(volne)]);
 assert.deepEqual(pilotCuticleColor({id:'黒皇クワガタ'},[0,-.3,.5],271,.96,base),base);
 assert.deepEqual(pilotCuticleColor(kamui,[0,-.3,.5],271,.8,base),base);
});

test('offline Blender occlusion only applies to exact pilot vertex topology and all poses retain it',()=>{
 const pilots=[['神威クワガタ','AI-093',25512],['嵐峰角ヴォルネ','mv-classic-094',26052]];
 for(const [name,id,count] of pilots){
  const card={name,id:name,catalogueId:id,rarity:'SSR'};
  const sample=pilotOcclusion(card,count);
  assert.equal(typeof sample,'function');
  assert.equal(pilotOcclusion(card,count-1),null);
  const vals=Array.from({length:count},(_,i)=>sample(i));
  assert.ok(Math.min(...vals)<.90&&Math.max(...vals)<=1&&Math.min(...vals)>=.62);
  // Legacy procedural bake is maintained for the non-authored comparator; current production pilots use the Blender asset.
  assert.ok(authoredPilotInfo(card));
 }
 assert.equal(pilotOcclusion({id:'黒皇クワガタ'},25512),null);
});

test('only the two pilot model IDs resolve their four-region UV source atlases',()=>{
 const a={id:'神威クワガタ'},b={id:'嵐峰角ヴォルネ'};
 assert.equal(pilotAtlasIdentity(a),'AI-093');assert.equal(pilotAtlasIdentity(b),'mv-classic-094');
 for(const c of [a,b]){
  const d=pilotAtlasData(c);assert.equal(d.length,128*128*3);
  const parts=new Set();for(const [x,y] of [[20,20],[80,20],[20,80],[80,80]])parts.add([...d.slice((y*128+x)*3,(y*128+x)*3+3)].join(','));
  assert.ok(parts.size>=3);
 }
 assert.notDeepEqual(pilotAtlasData(a),pilotAtlasData(b));
 assert.equal(pilotAtlasData({id:'黒皇クワガタ'}),null);
});

test('two genuine indexed Blender sculpts use unique closed 3D assets and articulated groups in production rendering',()=>{
 const cases=[['神威クワガタ','AI-093',4087,7826],['嵐峰角ヴォルネ','mv-classic-094',4611,8682]];
 for(const [name,id,vertices,triangles] of cases){
  const card={id:name,name,catalogueId:id,rarity:'SSR'};
  assert.deepEqual(authoredPilotInfo(card),{id,vertexCount:vertices,triangleCount:triangles,groupCount:8});
  const idle=authoredPilotVertexData(card,'idle');assert.equal(idle.byteLength,triangles*120);
  assert.ok(idle.byteLength<1024*1024&&idle.every(Number.isFinite));
  assert.deepEqual(stageVertexData(card),idle,'production scene uses authored mesh');
  assert.ok(solo3dPose('player','ready',null,1,card).yaw<0&&solo3dPose('cpu','ready',null,1,card).yaw>0);
  const strike=authoredPilotVertexData(card,'strike'),ko=authoredPilotVertexData(card,'knockout');
  assert.notDeepEqual(strike,idle);assert.notDeepEqual(ko,idle);
  assert.equal(strike.length,idle.length);assert.equal(ko.length,idle.length);
  let zmin=Infinity,zmax=-Infinity;for(let i=2;i<idle.length;i+=10){zmin=Math.min(zmin,idle[i]);zmax=Math.max(zmax,idle[i]);}
  assert.ok(zmin<.03&&zmax>.65,'volumetric model and tarsi reach ground');
 }
 assert.equal(authoredPilotVertexData({id:'黒皇クワガタ'}),null);
});

test('indexed authored pilot GPU path retains exact triangle geometry and rest UV across joint motion',()=>{
 for(const card of [{id:'神威クワガタ'},{id:'嵐峰角ヴォルネ'}]){
  const a=authoredPilotIndexedData(card,'idle',false),b=authoredPilotIndexedData(card,'strike',false),e=authoredPilotVertexData(card);
  assert.equal(a.stride,14);assert.equal(a.indices.length*10,e.length);
  assert.ok(a.data.byteLength+a.indices.byteLength<320000);
  assert.deepEqual(a.indices,b.indices);
  for(let i=0;i<a.indices.length;i++){
   const v=a.indices[i];assert.deepEqual([...a.data.slice(v*14,v*14+10)],[...e.slice(i*10,i*10+10)]);
  }
  for(let i=0;i<a.data.length;i+=14){
   assert.deepEqual([...a.data.slice(i+10,i+14)],[...b.data.slice(i+10,i+14)]);
   assert.ok(a.data[i+10]>=0&&a.data[i+10]<=1&&a.data[i+11]>=0&&a.data[i+11]<=1);
  }
  assert.notDeepEqual(a.data,b.data);
 }
});

test('authored GPU uses bounded indexed meshes, two high-detail textures, and releases both index and vertex buffers',()=>{
 const before={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 const live=new Set(),tex=new Set();let indexed=0,arrays=0,uploaded=[];
 const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,DEPTH_TEST:5,CULL_FACE:6,BLEND:7,SRC_ALPHA:8,ONE_MINUS_SRC_ALPHA:9,ARRAY_BUFFER:10,ELEMENT_ARRAY_BUFFER:11,STATIC_DRAW:12,FLOAT:13,TRIANGLES:14,COLOR_BUFFER_BIT:16,DEPTH_BUFFER_BIT:32,TEXTURE_2D:35,TEXTURE0:36,TEXTURE_MIN_FILTER:37,TEXTURE_MAG_FILTER:38,TEXTURE_WRAP_S:39,TEXTURE_WRAP_T:40,LINEAR:41,CLAMP_TO_EDGE:42,RGB:43,RGBA:44,UNSIGNED_BYTE:45,UNSIGNED_SHORT:46,UNSIGNED_SHORT_5_6_5:47,NEAREST:48,
 createShader(){return{}},shaderSource(){},compileShader(){},getShaderParameter(){return true},deleteShader(){},createProgram(){return{}},attachShader(){},linkProgram(){},getProgramParameter(){return true},useProgram(){},deleteProgram(){},enable(){},disable(){},blendFunc(){},depthMask(){},getAttribLocation(){return 1},getUniformLocation(){return 1},createBuffer(){const b={};live.add(b);return b},deleteBuffer(b){live.delete(b)},bindBuffer(){},bufferData(){},enableVertexAttribArray(){},disableVertexAttribArray(){},vertexAttribPointer(){},vertexAttrib3f(){},viewport(){},clearColor(){},clear(){},uniform3f(){},uniform1f(){},uniform1i(){},drawArrays(){arrays++},drawElements(){indexed++},
 createTexture(){const t={};tex.add(t);return t},deleteTexture(t){tex.delete(t)},activeTexture(){},bindTexture(){},texParameteri(){},texImage2D(...a){uploaded.push([a[3],a[4],a[7],a[8].byteLength])}};
 try{
  globalThis.document={hidden:false,createElement:()=>({setAttribute(){},getContext:()=>gl,addEventListener(){}})};
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
  const stage=createSolo3dStage({player:{id:'神威クワガタ',rarity:'SSR'},cpu:{id:'嵐峰角ヴォルネ',rarity:'SSR'},reducedMotion:true});
  assert.ok(stage);assert.equal(indexed,4,'2 model and 2 cast shadow indexed draws');assert.equal(arrays,2);
  assert.equal(stage.metrics().peakMeshBytes,695188+800428);assert.ok(stage.metrics().peakMeshBytes<1500000);assert.equal(stage.metrics().pilotTextureCount,2);assert.equal(stage.metrics().pilotTextureBytes,262144);
  assert.deepEqual(uploaded,[[256,256,47,131072],[256,256,47,131072]]);
  assert.equal(stage.metrics().pilotSupport.builds,2);assert.ok(stage.metrics().pilotSupport.bytes>0);
  stage.dispose();assert.equal(live.size,0);assert.equal(tex.size,0);assert.equal(stage.metrics().pilotSupport.bytes,0);assert.equal(stage.metrics().pilotSupport.count,0);
 }finally{for(const [k,v] of Object.entries(before)){if(v===undefined)delete globalThis[k];else globalThis[k]=v}}
});

test('high-detail authored GPU LOD has actual added sculpted geometry, stable part UV, and bounded memory',()=>{
 for(const [name,n,t,bytes] of [['神威クワガタ',10283,19890,695188],['嵐峰角ヴォルネ',11861,22702,800428]]){
  const card={id:name};const hi=authoredPilotHighInfo(card),lo=authoredPilotInfo(card);
  assert.equal(hi.vertexCount,n);assert.equal(hi.triangleCount,t);assert.equal(hi.groupCount,8);
  assert.ok(hi.triangleCount>2.4*lo.triangleCount);
  const a=authoredPilotIndexedData(card,'idle'),b=authoredPilotIndexedData(card,'special');
  assert.equal(a.data.length,n*14);assert.equal(a.indices.length,t*3);
  assert.equal(a.data.byteLength+a.indices.byteLength,bytes);
  assert.ok(bytes<1024*1024&&a.data.every(Number.isFinite));
  assert.deepEqual(a.indices,b.indices);
  for(let i=0;i<a.data.length;i+=14)assert.deepEqual([...a.data.slice(i+10,i+14)],[...b.data.slice(i+10,i+14)]);
  assert.notDeepEqual(a.data,b.data);
  assert.equal(stageVertexData(card,'idle').length,lo.triangleCount*30,'CPU fallback remains bounded lower-detail same sculpt');
 }
 assert.equal(authoredPilotHighInfo({id:'黒皇クワガタ'}),null);
});

test('the dense sculpt uses baked local mesh occlusion rather than uniform bright cuticle',()=>{
 for(const id of ['神威クワガタ','嵐峰角ヴォルネ']){
  const a=authoredPilotIndexedData({id}),ao=[];
  for(let i=13;i<a.data.length;i+=14)ao.push(a.data[i]);
  assert.ok(Math.min(...ao)<.6&&Math.max(...ao)===1);
  assert.ok(ao.some(x=>x>.9)&&ao.some(x=>x<.75));
 }
});

test('authored pilot support correction preserves intended clearance for both render LODs and all motion phases',()=>{
 for(const id of ['神威クワガタ','嵐峰角ヴォルネ'])for(const high of [false,true])for(const side of ['player','cpu']){
  const card={id},event={outcome:1,skillUsed:true,knockout:true};
  const poses=[solo3dPose(side,'ready',null,1,card),solo3dPose(side,'play',null,.25,card),solo3dPose(side,'result','player',1,card),...[.1,.3,.42,.55,.91,1].map(t=>solo3dPose(side,'impact',event,t,card))];
  for(const p of poses){
   const q=groundedPilotPose(card,p,high),{data,stride}=authoredPilotIndexedData(card,p.pose,high);
   assert.ok(Math.abs(q.x)<=Math.abs(p.x)+1e-6);assert.equal(q.tilt,p.tilt);assert.equal(q.pose,p.pose);
   const co=Math.cos(p.yaw??0),si=Math.sin(p.yaw??0),st=Math.sin(p.tilt),ct=Math.cos(p.tilt),cr=Math.cos(p.roll??0),sr=Math.sin(p.roll??0);
   let min=Infinity;
   for(let i=0;i<data.length;i+=stride){const x=co*p.facing*data[i+1]+si*p.facing*data[i];const z=sr*(si*p.facing*data[i+1]-co*p.facing*data[i])+cr*data[i+2];min=Math.min(min,q.z+q.scale*(-st*x+ct*z));}
   assert.ok(Math.abs(min-(p.z+.006))<1e-5,id+' '+side+' '+p.pose+' '+min);
  }
 }
 const c={id:'other'},p=solo3dPose('player','ready',null,1,c);assert.equal(groundedPilotPose(c,p),p);
});

test('dynamic pilot rotation reuses packed support data and exactly bounds both LODs',()=>{
 const support=createPilotSupportCache();
 const cards=[{id:'神威クワガタ'},{id:'嵐峰角ヴォルネ'}];
 for(const card of cards)for(const high of [false,true]){
  const {data,stride}=authoredPilotIndexedData(card,'idle',high);
  for(let i=0;i<40;i++){
   const base=solo3dPose('player','ready',null,1,card),p={...base,pose:'idle',x:i%2?2:-2,yaw:-.32+i*.007,roll:.18*Math.sin(i*.19),tilt:.3*Math.cos(i*.17)};
   const q=groundedPilotPose(card,p,high,support);
   const co=Math.cos(p.yaw),si=Math.sin(p.yaw),cr=Math.cos(p.roll),sr=Math.sin(p.roll),cs=Math.cos(p.tilt),sn=Math.sin(p.tilt);
   let min=Infinity,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
   for(let j=0;j<data.length;j+=stride){
    const x=co*p.facing*data[j+1]+si*p.facing*data[j],y=si*p.facing*data[j+1]-co*p.facing*data[j];
    const ry=cr*y-sr*data[j+2],rz=sr*y+cr*data[j+2];
    const wx=q.x+q.scale*(cs*x+sn*rz),wy=q.y+q.scale*ry,wz=q.z+q.scale*(-sn*x+cs*rz);
    const clipX=wx*STAGE_VIEW_SCALE,clipY=(wz*STAGE_CAMERA_Z+wy*STAGE_CAMERA_Y-STAGE_GROUND_OFFSET)*STAGE_VIEW_SCALE*STAGE_CANVAS_WIDTH/STAGE_CANVAS_HEIGHT;
    min=Math.min(min,wz);minX=Math.min(minX,clipX);maxX=Math.max(maxX,clipX);minY=Math.min(minY,clipY);maxY=Math.max(maxY,clipY);
   }
   assert.ok(Math.abs(min-(p.z+.006))<1e-5,'exact support height');
   assert.ok(minX>=-.94001&&maxX<=.94001,'horizontal safe margin');
   assert.ok(minY>=-1.00001&&maxY<=1.00001,'vertical model remains visible');
   assert.equal(q.pose,p.pose);assert.equal(q.scale,p.scale);
  }
 }
 assert.equal(support.metrics().builds,4,'160 changing rotations generate only four support buffers');
 assert.equal(support.metrics().count,4);
 for(const card of cards)for(const pose of ['windup','strike','recoil','landing','knockout','victory']){
  groundedPilotPose(card,{...solo3dPose('player','ready',null,1,card),pose},true,support);
  assert.ok(support.metrics().count<=PILOT_SUPPORT_LIMIT);
  assert.ok(support.metrics().bytes<=PILOT_SUPPORT_BYTES&&support.metrics().peakBytes<=PILOT_SUPPORT_BYTES);
 }
 support.clear();assert.equal(support.metrics().count,0);assert.equal(support.metrics().bytes,0);
});
