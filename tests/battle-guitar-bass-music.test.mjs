import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle soundtrack contains plucked guitar-like lead and bass notes',()=>{
 assert.ok(audio.includes("frequency:hz,end:hz*.992,duration:.205,type:'sawtooth'"));
 assert.ok(audio.includes("frequency:hz*2,end:hz*1.98,duration:.095,type:'triangle'"));
 assert.ok(audio.includes("frequency:battleBass[Math.floor(step/4)%battleBass.length]"));
 assert.ok(audio.includes('music:true'));
});
