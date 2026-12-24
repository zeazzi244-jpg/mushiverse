import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const build=readFileSync(new URL('../scripts/build-web.mjs',import.meta.url),'utf8');
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('release build includes the 3D module imported by the formal battle',()=>{
 const excluded=build.match(/const developmentOnly = new Set\(\[([^\]]*)\]\)/)?.[1]||'';
 assert.doesNotMatch(excluded,/battle-webgl-model\.mjs/);
 assert.match(battle,/from ["']\.\/js\/battle-webgl-model\.mjs["']/);
});
test('release build still excludes experimental standalone prototype',()=>{
 assert.match(build,/developmentOnly = new Set\(\[join\(root,'battle-3d-prototype\.html'\)\]\)/);
});
test('built web bundle contains WebGL module after build',()=>{
 const path=new URL('../www/js/battle-webgl-model.mjs',import.meta.url);
 assert.ok(existsSync(path),'Run npm run build:web before release tests; WebGL module must ship in www/js');
});

test('release build refuses missing formal battle dependencies before signing',()=>{
 for(const asset of ['battle-v2.html','js/battle-webgl-model.mjs','js/battle-insect-mesh.mjs','js/battle-sfx.mjs','js/battle-special-signatures.mjs']){
  assert.ok(build.includes("'"+asset+"'"),'missing mandatory dependency: '+asset);
 }
 assert.ok(build.includes('Release bundle is missing formal 3D battle dependency:'));
});
