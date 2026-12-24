import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sfx=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('WebAudio volume falls back to audible level when storage is blocked',()=>{
 const start=sfx.indexOf('function volume(){');
 const end=sfx.indexOf('export function battleAudioEnabled()',start);
 assert.ok(start>=0&&end>start);
 assert.match(sfx.slice(start,end),/catch\{return \.75\}/);
});
