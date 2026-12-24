import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('sound playback does not access throwing iOS localStorage getter outside guarded volume()',()=>{
 const start=source.indexOf('function playSound(');
 const end=source.indexOf('export function startBattleMusic(',start);
 assert.ok(start>=0&&end>start);
 const playback=source.slice(start,end);
 assert.doesNotMatch(playback,/window\.localStorage/);
 assert.match(playback,/\*volume\(\)\*2\.1/);
});
