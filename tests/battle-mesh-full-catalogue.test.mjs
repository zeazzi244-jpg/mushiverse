import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {insectMesh,insectSpecies,insectVisualTier} from '../js/battle-insect-mesh.mjs';
const window={};
const context={window,URL,document:{baseURI:'https://test.invalid/index.html'}};
for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js'])
  runInNewContext(readFileSync(new URL('../js/'+file,import.meta.url),'utf8'),context);
const roster=[...window.mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards];
test('all 400 live catalogue insects produce distinct finite 3D geometry with normal quality',()=>{
  assert.equal(roster.length,400);
  assert.equal(new Set(roster.map(c=>c.name)).size,400);
  const shapes=new Set();
  for(const row of roster){
    const card={id:row.name,rarity:row.rarity,trait:0};
    const species=insectSpecies(card,window);
    assert.ok(species,row.name);
    const mesh=insectMesh(card,species);
    assert.ok(mesh.length>50&&mesh.length<12000,row.name);
    for(const face of mesh)for(const v of face.slice(0,3))assert.ok(v.every(Number.isFinite),row.name);
    shapes.add(createHash('sha256').update(JSON.stringify(mesh.map(r=>r.slice(0,3)))).digest('hex'));
    assert.equal(insectVisualTier(card),'semi-real-3d');
  }
  assert.equal(shapes.size,400);
  assert.equal(insectVisualTier({id:'アルバセラフ',rarity:'LR'}),'mythic-cinematic');
});

test('legacy dragonfly and ladybird identities select their recognizable silhouettes',()=>{
  const dragon=window.mushiverseClassicCards.find(c=>c.legacyName==='オニヤンマ');
  const bug=window.mushiverseClassicCards.find(c=>c.legacyName==='ナナホシテントウ');
  const id={id:dragon.name,rarity:dragon.rarity};
  assert.deepEqual(insectMesh(id,insectSpecies(id,window)),insectMesh(id,'dragonfly'));
  assert.ok(insectMesh({id:bug.name,rarity:bug.rarity},insectSpecies({id:bug.name},window)).length>
    insectMesh({id:bug.name,rarity:bug.rarity},'beetle').length);
});
