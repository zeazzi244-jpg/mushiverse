import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle soundtrack uses fast palm-muted metal riffs, power chords, bass and double-kick',()=>{
 assert.ok(audio.includes('const metalRiff='));
 assert.ok(audio.includes('const metalBass='));
 assert.ok(audio.includes('metalNote(ctx,hz,crisis?.17:.125'));
 assert.ok(audio.includes('metalNote(ctx,hz*1.5'));
 assert.ok(audio.includes('frequency:metalBass[position%metalBass.length]'));
 assert.ok(audio.includes('frequency:145,end:45'));
 assert.ok(audio.includes('musicTimer=setInterval(beat,125)'));
 assert.ok(audio.includes('music:true'));
});
