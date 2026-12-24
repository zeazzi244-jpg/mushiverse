import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('HP bars update severity classes for both fighters',()=>{
 assert.match(html,/\['playerHpBar',state\.playerHp\[state\.index\],p\.hp\]/);
 assert.match(html,/\['enemyHpBar',state\.enemyHp,enemy\.hp\]/);
 assert.match(html,/bar\.classList\.toggle\('medium',ratio>\.25&&ratio<=\.5\)/);
 assert.match(html,/bar\.classList\.toggle\('critical',ratio>0&&ratio<=\.25\)/);
});
test('HP colors transition green to yellow to red',()=>{
 assert.match(html,/#72f081,#19aa4e/);
 assert.match(html,/#ffe273,#e7a62c/);
 assert.match(html,/#ff745d,#df2525/);
});
test('critical pulsing is disabled for reduced motion',()=>{
 assert.match(html,/\.hp\.critical\{animation:none\}/);
});
