import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {insectSpecies} from '../js/battle-insect-mesh.mjs';
import {stageVertexData,solo3dPose,createSolo3dStage,CONTACT_POINT} from '../js/solo-3d-stage.mjs';
const beetle={id:'双隆角ヴァルト',rarity:'R',species:'rhinoceros-beetle'};
test('all 400 named insects have unique finite real vertex data, without mutating the catalogue',()=>{
 const window={};const context={window,URL,document:{baseURI:'https://test.invalid/index.html'}};
 for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js'])
  runInNewContext(readFileSync(new URL('../js/'+file,import.meta.url),'utf8'),context);
 const rows=[...window.mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards];
 assert.equal(rows.length,400);const hashes=new Set();
 for(const row of rows){
  const card=Object.freeze({id:row.name,rarity:row.rarity,species:insectSpecies({id:row.name},window)});
  assert.ok(card.species,row.name);const data=stageVertexData(card);
  assert.ok(data.length>300&&data.length%30===0&&data.every(Number.isFinite),row.name);
  hashes.add(createHash('sha256').update(Buffer.from(data.buffer)).digest('hex'));
 }
 assert.equal(hashes.size,400);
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
test('unavailable WebGL returns null without an exception or changes to combat state',()=>{
 const original=globalThis.document;
 try{globalThis.document={createElement:()=>({setAttribute(){},getContext:()=>null})};
  assert.equal(createSolo3dStage({player:beetle,cpu:beetle}),null);
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original}
});
test('finite rendering uses one canvas, bounded mesh cache, depth, and disposes on close',()=>{
 const original={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 let live=new Set(),draws=0,disposed=0,queued=new Map(),id=0;
 const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,DEPTH_TEST:5,CULL_FACE:6,ARRAY_BUFFER:7,STATIC_DRAW:8,FLOAT:9,TRIANGLES:10,COLOR_BUFFER_BIT:16,DEPTH_BUFFER_BIT:32,
  createShader:()=>({}),shaderSource(){},compileShader(){},getShaderParameter:()=>true,deleteShader(){},createProgram:()=>({}),attachShader(){},linkProgram(){},getProgramParameter:()=>true,useProgram(){},enable(n){assert.equal(n,5);},disable(){},
  getAttribLocation:()=>1,getUniformLocation:()=>1,createBuffer(){const b={};live.add(b);return b;},deleteBuffer(b){live.delete(b)},bindBuffer(){},bufferData(){},enableVertexAttribArray(){},vertexAttribPointer(){},
  viewport(){},clearColor(){},clear(){},uniform3f(){},uniform1f(){},drawArrays(){draws++},deleteProgram(){disposed++}};
 try{
  globalThis.document={hidden:false,createElement:()=>({setAttribute(){},getContext:()=>gl,addEventListener(){}})};
  globalThis.requestAnimationFrame=fn=>{queued.set(++id,fn);return id};globalThis.cancelAnimationFrame=n=>queued.delete(n);
  const stage=createSolo3dStage({player:beetle,cpu:{...beetle,id:'対戦相手'},assist:{id:'アルバセラフ',rarity:'LR',species:'butterfly'}});
  assert.ok(stage);assert.equal(draws,3);assert.equal(queued.size,0,'no idle RAF');
  stage.present('impact',{outcome:1,skillUsed:true},720);assert.equal(queued.size,1);assert.ok(live.size<=8);
  stage.pause();assert.equal(queued.size,0);stage.resume();assert.equal(queued.size,0);
  stage.dispose();assert.equal(live.size,0);assert.equal(disposed,1);assert.equal(queued.size,0);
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
