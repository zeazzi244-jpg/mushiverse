import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const sfx=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
test('battle impact and draw sound cues exist in the audio engine',()=>{
 for(const cue of ['hit-dealt','hit-received','tie']){
  assert.ok(battle.includes("'"+cue+"'"),'battle should request '+cue);
  assert.ok(sfx.includes("kind==='"+cue+"'"),'audio engine must implement '+cue);
 }
});
test('all six signature family impact sounds exist',()=>{
 for(const family of ['thunder','slash','quake','cyclone','flare','starlight']){
  assert.ok(sfx.includes("kind==='special-"+family+"'"));
 }
});
