import test from 'node:test';
import assert from 'node:assert/strict';
import {insectPortrait,insectMesh} from '../js/battle-insect-mesh.mjs';

function canvas(){
 const operations=[];
 const ctx={beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){operations.push('fill');},stroke(){},
  drawImage(){operations.push('cached');},set fillStyle(value){},set strokeStyle(value){},set lineWidth(value){}};
 return {width:0,height:0,className:'',dataset:{},setAttribute(){},getContext(){return ctx;},operations};
}
test('mesh renderer uses species cache keys and reuses matching renders',()=>{
 const oldWindow=globalThis.window,oldDocument=globalThis.document;
 const created=[];
 try{
  globalThis.window={mushiverseOriginalCard:()=>({slug:'stag-beetle'})};
  globalThis.document={createElement:()=>{const c=canvas();created.push(c);return c;}};
  const card={id:'架空昆虫メッシュ試験',trait:1,species:'stag-beetle'};
  assert.ok(insectPortrait(card,'player'));
  assert.ok(created[0].operations.includes('fill'));
  assert.ok(insectPortrait(card,'player'));
  assert.ok(created[1].operations.includes('cached'));
  assert.ok(insectPortrait({...card,species:'butterfly'},'player'));
  assert.ok(created[2].operations.includes('fill'),'different species must not reuse the wrong model');
 }finally{
  if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
  if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
 }
});
test('catalog errors do not prevent the insect model from rendering',()=>{
 const oldWindow=globalThis.window,oldDocument=globalThis.document;
 try{
  globalThis.window={mushiverseOriginalCard(){throw Error('catalog unavailable');}};
  globalThis.document={createElement:()=>canvas()};
  assert.doesNotThrow(()=>insectPortrait({id:'架空昆虫フォールバック',trait:0},'cpu'));
 }finally{
  if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
  if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
 }
});

test('mixed-case species slugs render the same mesh geometry',()=>{
 const a=insectMesh({id:'架空昆虫・大小文字',trait:1},'StAg-BeEtLe');
 const b=insectMesh({id:'架空昆虫・大小文字',trait:1},'stag-beetle');
 assert.deepEqual(a,b);
});
