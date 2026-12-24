import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const sfx=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('all fixed battle cues resolve to synthesized sounds',()=>{
 const fixed=[...battle.matchAll(/playCue\('([^']+)'/g)].map(match=>match[1]);
 assert.ok(fixed.length>=8,'expected core battle cue coverage');
 for(const cue of fixed)assert.ok(sfx.includes("kind==='"+cue+"'"),'missing cue: '+cue);
});
test('dynamic rock-paper-scissors and outcome cues resolve',()=>{
 for(const cue of ['rps-rock','rps-scissors','rps-paper','hit-dealt','hit-received','win','loss','special-ready']){
  assert.ok(sfx.includes("kind==='"+cue+"'"),'missing dynamic cue: '+cue);
 }
});
