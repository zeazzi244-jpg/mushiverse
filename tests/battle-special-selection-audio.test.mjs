import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('special selection plays an implemented sound cue',()=>{
 assert.ok(html.includes("playCue(special?'special-ready':'rps-'+move,true)"));
 assert.ok(audio.includes("kind==='special-ready'"));
 assert.ok(!html.includes("playCue(special?'special':'rps-'+move,true)"));
});
