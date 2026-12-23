import test from 'node:test';
import assert from 'node:assert/strict';
import {insectMesh,insectVisualTier} from '../js/battle-insect-mesh.mjs';

const card=(id,rarity='N',trait=0)=>({id,rarity,trait});
test('only the named LR ALBA SERAPH receives mythic cinematic treatment',()=>{
  assert.equal(insectVisualTier(card('創世の白蝶・アルバセラフ','LR',3)),'mythic-cinematic');
  assert.equal(insectVisualTier(card('ALBA SERAPH','LR',3)),'mythic-cinematic');
  assert.equal(insectVisualTier(card('アルバセラフ','SSR',3)),'semi-real-3d');
  assert.equal(insectVisualTier(card('別の昆虫','LR',3)),'semi-real-3d');
  assert.equal(insectVisualTier(card('アルバセラフ','LR',0)),'mythic-cinematic');
});
test('all supported insect archetypes create finite, nonempty triangle meshes',()=>{
  for(const species of ['rhinoceros-beetle','stag-beetle','butterfly','dragonfly','mantis','generic']){
    const mesh=insectMesh(card('試験昆虫'+species),species);
    assert.ok(mesh.length>50,species);
    for(const face of mesh){
      assert.equal(face.length,5);
      for(const vertex of face.slice(0,3))assert.ok(vertex.every(Number.isFinite),species);
    }
  }
});
test('same identity produces identical shape and different identities vary geometry',()=>{
  const a=insectMesh(card('紅のカブト'),'rhinoceros-beetle');
  const b=insectMesh(card('紅のカブト'),'rhinoceros-beetle');
  const c=insectMesh(card('蒼のカブト'),'rhinoceros-beetle');
  assert.deepEqual(a,b);
  assert.notDeepEqual(a,c);
});
test('mesh generation does not mutate input cards',()=>{
  const input=Object.freeze(card('アルバセラフ','LR',3));
  insectMesh(input,'butterfly');
  assert.equal(input.id,'アルバセラフ');
});
