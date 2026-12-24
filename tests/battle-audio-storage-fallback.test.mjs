import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('blocked localStorage must not silently mute all battle audio',()=>{
 const start=battle.indexOf('function soundVolume(){');
 const end=battle.indexOf('function stopSound()',start);
 assert.ok(start>=0&&end>start);
 const volume=battle.slice(start,end);
 assert.match(volume,/catch\{return \.75\}/);
 assert.match(volume,/getItem\('mushiverse-battle-mute'\)==='true'/);
});
