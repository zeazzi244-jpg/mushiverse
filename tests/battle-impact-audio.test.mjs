import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sfx=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
const page=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
test('impact sounds distinguish attacking and taking damage',()=>{
 assert.match(sfx,/kind==='hit-dealt'/);
 assert.match(sfx,/kind==='hit-received'/);
 assert.match(page,/sound\(attacker===0\?'hit-dealt':'hit-received'\)/);
});
test('tie sound is separate from damage effects',()=>{
 assert.match(page,/else if\(draw\)\{sound\('tie'\)/);
 assert.match(page,/if\(attacker>=0\)\{supportAssist/);
});
