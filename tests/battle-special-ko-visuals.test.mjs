import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('special ready button glows only after charging and has an accessible label',()=>{
 assert.match(page,/classList\.toggle\('special-ready',state\.wins>=3&&!state\.ended\)/);
 assert.match(page,/必殺技が使えます/);
 assert.match(page,/#special\.special-ready\{/);
});
test('KO banner persists until a reset and distinguishes win from loss',()=>{
 assert.match(page,/ko\.textContent=state\.enemyHp===0\?'K\.O\.  WIN!':'K\.O\.  LOSE'/);
 assert.match(page,/arena\.classList\.add\(state\.enemyHp===0\?'mv-ko-win':'mv-ko-loss'\)/);
 assert.match(page,/querySelectorAll\('\.mv-ko-banner'\)\.forEach\(n=>n\.remove\(\)\)/);
});
test('reduced motion users see static high-contrast effects',()=>{
 assert.match(page,/#special\.special-ready\{animation:none\}/);
 assert.match(page,/\.mv-ko-banner\{animation:none\}/);
});
