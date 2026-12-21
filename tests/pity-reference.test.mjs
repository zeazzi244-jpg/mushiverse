import assert from 'node:assert/strict';
import test from 'node:test';
import {previewGuarantees,remaining} from './fixtures/pity-reference.mjs';
const zero={srMisses:0,ssrMisses:0};
test('30th miss is SR+, 100th miss is SSR+, across 10-draw boundaries',()=>{
  let state=zero,results=[];
  for(let i=0;i<10;i++){
    const batch=previewGuarantees(state,Array(10).fill('N'));
    state=batch.next;results.push(...batch.results);
  }
  assert.deepEqual(results.flatMap((r,i)=>r.guaranteed?[[i+1,r.rarity]]:[]),[[30,'SR'],[60,'SR'],[90,'SR'],[100,'SSR']]);
  assert.deepEqual(state,zero);
});
test('natural SR resets SR only; natural SSR resets both',()=>{
  const sr=previewGuarantees({srMisses:29,ssrMisses:98},['SR']);
  assert.deepEqual(sr.next,{srMisses:0,ssrMisses:99});
  assert.equal(sr.results[0].guaranteed,false);
  assert.equal(previewGuarantees(sr.next,['R']).results[0].rarity,'SSR');
  assert.deepEqual(previewGuarantees({srMisses:10,ssrMisses:50},['SSR']).next,zero);
});
test('coincident threshold uses higher tier and existing verified LR is never overwritten or created',()=>{
  const both={srMisses:29,ssrMisses:99};
  assert.equal(previewGuarantees(both,['N']).results[0].rarity,'SSR');
  assert.deepEqual(previewGuarantees(both,['LR']),{results:[{rolled:'LR',rarity:'LR',guaranteed:false}],next:zero});
  for(const tier of ['N','R','SR','SSR']){
    assert.notEqual(previewGuarantees(both,[tier]).results[0].rarity,'LR');
  }
});
test('10-draw result advances one card at a time but leaves input state untouched',()=>{
  const state=Object.freeze({srMisses:27,ssrMisses:95});
  const batch=previewGuarantees(state,Object.freeze(Array(10).fill('R')));
  assert.deepEqual(batch.results.flatMap((r,i)=>r.guaranteed?[[i+1,r.rarity]]:[]),[[3,'SR'],[5,'SSR']]);
  assert.deepEqual(state,{srMisses:27,ssrMisses:95});
  assert.deepEqual(batch.next,{srMisses:5,ssrMisses:5});
});
test('unknown or corrupt counter must not produce a countdown',()=>{
  assert.equal(remaining(null),null);
  assert.equal(remaining({srMisses:30,ssrMisses:0}),null);
  assert.deepEqual(remaining({srMisses:29,ssrMisses:99}),{sr:1,ssr:1});
  for(const bad of [{srMisses:-1,ssrMisses:0},{srMisses:0,ssrMisses:100},{srMisses:NaN,ssrMisses:0}]){
    assert.throws(()=>previewGuarantees(bad,['N']));
  }
  assert.throws(()=>previewGuarantees(zero,['unknown']));
  assert.throws(()=>previewGuarantees(zero,[]));
});
