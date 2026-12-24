import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const formal=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const demo=readFileSync(new URL('../battle-3d-prototype.html',import.meta.url),'utf8');
test('formal countdown sound and animation fire on each decrement',()=>{
 assert.match(formal,/state\.seconds--;playCue\('countdown'\);const clock=el\('clock'\)/);
 assert.match(formal,/clock\.classList\.add\('tick-pop'\)/);
 assert.match(formal,/classList\.toggle\('final-count',state\.seconds<=3&&state\.seconds>0\)/);
});
test('3D countdown has visible clock and red final-three state',()=>{
 assert.match(demo,/id="demo-clock" role="timer"/);
 assert.match(demo,/seconds--;sound\('countdown'\);updateDemoClock\(true\)/);
 assert.match(demo,/clock\.classList\.toggle\('final',seconds<=3\)/);
});
test('both countdown animations respect reduced-motion preference',()=>{
 assert.match(formal,/#clock\.tick-pop,#clock\.final-count\.tick-pop\{animation:none\}/);
 assert.match(demo,/\.demo-clock\.thump\{animation:none\}/);
});
