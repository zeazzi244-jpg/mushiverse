import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
test('HP hit flash only triggers on damage, not on reset',()=>{
 assert.match(page,/target<from&&!instant/);
 assert.match(page,/track\.classList\.add\('hit-flash'\)/);
});
test('critical HP pulse only shows for living fighters at or below 25 HP',()=>{
 assert.match(page,/displayedHp\[i\]>0&&displayedHp\[i\]<=25/);
 assert.match(page,/fighter\.low-hp \.value/);
});
test('reduced motion suppresses flashing and pulsing',()=>{
 assert.match(page,/prefers-reduced-motion:reduce/);
 // The reduced-motion rule may also include KO and special-effect selectors.
 const reduced=page.slice(page.indexOf('@media(prefers-reduced-motion:reduce)'));
 assert.match(reduced,/\.hp\.hit-flash,\.fighter\.low-hp \.value(?:,[^{]+)?\{animation:none\}/);
});
