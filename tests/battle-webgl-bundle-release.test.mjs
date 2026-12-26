import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const build=readFileSync(new URL('../scripts/build-web.mjs',import.meta.url),'utf8');
const rules=readFileSync(new URL('../js/solo-battle.mjs',import.meta.url),'utf8');
test('release 2D rules use the lightweight existing catalogue resolver only',()=>{
 assert.match(rules,/from ['"]\.\/battle-insect-species\.mjs['"]/);
 assert.doesNotMatch(rules,/battle-insect-mesh\.mjs/);
});
test('experimental source files remain in Git but are excluded from fresh releases',()=>{
 for(const p of ['battle-3d-prototype.html','js/battle-webgl-model.mjs','js/battle-insect-mesh.mjs']){
  assert.ok(existsSync(p),'source must be preserved: '+p);
  assert.ok(!existsSync('www/'+p),'unused 3D file inside signed bundle: '+p);
 }
});
test('built 2D runtime has real training, roster and preserved species identity modules',()=>{
 for(const p of ['battle-v2.html','js/battle-v1-preview.mjs','js/solo-battle.mjs','js/battle-insect-species.mjs','js/battle-sfx.mjs','js/battle-ko-narration.mjs','js/battle-special-signatures.mjs'])assert.ok(existsSync('www/'+p),'required offline dependency '+p);
});
test('release preflight refuses missing formal 2D battle dependencies before signing',()=>{
 for(const asset of ['battle-v2.html','js/battle-insect-species.mjs','js/solo-battle.mjs','js/battle-v1-preview.mjs','js/battle-sfx.mjs','js/battle-ko-narration.mjs','js/battle-special-signatures.mjs'])assert.ok(build.includes("'"+asset+"'"),'missing mandatory dependency: '+asset);
 assert.ok(build.includes('Release bundle is missing formal 2D battle dependency:'));
});
