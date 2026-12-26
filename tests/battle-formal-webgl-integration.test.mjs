import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const legacy=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const solo=readFileSync(new URL('../js/battle-v1-preview.mjs',import.meta.url),'utf8');
const rules=readFileSync(new URL('../js/solo-battle.mjs',import.meta.url),'utf8');
const renderer=readFileSync(new URL('../js/battle-webgl-model.mjs',import.meta.url),'utf8');

test('approved official 2D battle and training do not initialize archived WebGL renderer',()=>{
 for(const source of [legacy,solo,rules])assert.doesNotMatch(source,/battle-webgl-model\.mjs|battle-insect-mesh\.mjs|activeBattleModels|mushiverseCreateBattleModel|webglcontextlost/);
 assert.match(solo,/arena\.dataset\.visualMode='art'/);
 assert.match(legacy,/const src=cardImage\(card\)/);
 assert.match(renderer,/export function createBattleModel\(/,'archived 3D authoring remains in source control');
});
test('2D battle keeps card-based strike, recoil and special choreography',()=>{
 assert.match(legacy,/if\(dealt>0\)\{arena\.classList\.add\('attack-by-player','hit-enemy'\)/);
 assert.match(legacy,/if\(taken>0\)arena\.classList\.add\('attack-by-enemy','hit-player'\)/);
 assert.match(legacy,/if\(special&&dealt>0\)\{arena\.classList\.add\('special-effect','mv-special-impact'\)/);
 assert.match(solo,/animateArcadeBeat\(/);
});
