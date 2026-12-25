import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('special attack name is shown during reveal before the impact timer',()=>{
 const start=html.indexOf('function resolve(');
 const resolve=html.slice(start,html.indexOf("document.querySelectorAll('[data-move]')",start));
 assert.ok(resolve.indexOf('showSpecialWindup(p)')>=0);
 assert.ok(resolve.indexOf('showSpecialWindup(p)')<resolve.indexOf('impactTimer=setTimeout'));
});
test('windup name uses textContent and is cleared with transient effects',()=>{
 assert.match(html,/banner\.textContent=move\.name/);
 assert.match(html,/querySelectorAll\('\.mv-special-name'\)\.forEach\(n=>n\.remove\(\)\)/);
 assert.match(html,/\.classList\.remove\('mv-special-windup'(?:,'mv-special-impact')?\)/);
});
test('reduced motion setting disables windup animation',()=>{
 assert.match(html,/\.mv-special-name\{animation:none\}/);
});
