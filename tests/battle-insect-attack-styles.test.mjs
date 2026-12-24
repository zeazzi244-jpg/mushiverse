import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attackStyleFor} from '../js/battle-special-signatures.mjs';
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('explicit attack style overrides name inference',()=>{
 assert.equal(attackStyleFor({name:'白蝶',attackStyle:'horn'}),'horn');
 assert.equal(attackStyleFor({name:'角の虫',attackStyle:'jaw'}),'jaw');
});
test('insect morphology provides deterministic fallback',()=>{
 assert.equal(attackStyleFor({name:'白蝶の使者'}),'wing');
 assert.equal(attackStyleFor({name:'鋸顎ザグリオ'}),'jaw');
 assert.equal(attackStyleFor({name:'双隆角ヴァルト'}),'horn');
 assert.equal(attackStyleFor({name:'未知の虫'}),'charge');
});
test('all four normal hit animations are available and clear after hit',()=>{
 for(const style of ['horn','jaw','wing','charge'])assert.ok(page.includes('[data-attack-style='+style+']'));
 assert.match(page,/delete el\('arena'\)\.dataset\.attackStyle/);
 assert.match(page,/mushiverseAttackStyleFor\?\.\(current\(\)\)/);
});
