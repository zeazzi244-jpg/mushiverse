import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('special impact effects survive until after the 950ms launch animation',()=>{
 assert.match(html,/effectTimer=setTimeout\(clearEffects,special\?1180:1000\)/);
 assert.match(html,/\},special\?1550:1200\)\}/);
});
test('impact and HP change still occur before the KO decision',()=>{
 const start=html.indexOf('function resolve(');
 const end=html.indexOf("document.querySelectorAll('[data-move]')",start);
 const resolve=html.slice(start,end);
 assert.ok(resolve.indexOf('state.enemyHp-=dealt')<resolve.indexOf("finish('勝利！"));
 assert.ok(resolve.indexOf('impactTimer=setTimeout')<resolve.indexOf('roundTimer=setTimeout'));
});
