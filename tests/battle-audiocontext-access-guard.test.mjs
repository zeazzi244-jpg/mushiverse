import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('AudioContext getter is inside exception guard',()=>{
 const start=source.indexOf('function getContext(){');
 const end=source.indexOf('function tone(',start);
 assert.ok(start>=0&&end>start);
 const section=source.slice(start,end);
 assert.match(section,/try\{\s*const Constructor=window\.AudioContext\|\|window\.webkitAudioContext;/);
 assert.match(section,/catch\{return null;\}/);
});
