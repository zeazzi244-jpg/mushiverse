import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const formal=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const demo=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
const sfx=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('formal battle plays a cue on every countdown decrement',()=>{
 assert.match(formal,/state\.seconds--;playCue\('countdown'\);/);
 assert.doesNotMatch(formal,/state\.seconds<=3&&state\.seconds>0\)playCue\('countdown'\)/);
});
test('3D battle prototype also plays countdown on each decrement',()=>{
 assert.match(demo,/seconds--;sound\('countdown'\);updateDemoClock\(true\);if\(seconds<=0\)/);
});
test('countdown uses a deep two-layer original impact',()=>{
 assert.match(sfx,/kind==='countdown'/);
 assert.match(sfx,/frequency:145,end:62/);
 assert.match(sfx,/frequency:85,end:42/);
});
