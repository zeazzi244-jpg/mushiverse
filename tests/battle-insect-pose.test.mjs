import test from 'node:test';
import assert from 'node:assert/strict';
import {insectMesh,insectPortrait,INSECT_POSES} from '../js/battle-insect-mesh.mjs';
test('horns, mandibles, wings and forelegs change bounded 3D pose geometry instead of only moving a picture',()=>{
 for(const species of ['stag-beetle','rhinoceros-beetle','mantis','butterfly','dragonfly','grasshopper']){
  const card={id:'姿勢'+species,rarity:'SSR'};
  const idle=insectMesh(card,species,'idle');
  for(const pose of INSECT_POSES.filter(p=>p!=='idle')){
   const mesh=insectMesh(card,species,pose);assert.equal(mesh.length,idle.length);
   assert.notDeepEqual(mesh,idle,species+' '+pose);
   for(const face of mesh)for(const point of face.slice(0,3))assert.ok(point.every(Number.isFinite));
  }
 }
});
