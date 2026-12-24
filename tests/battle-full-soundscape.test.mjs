import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const audio=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('all core battle moments have original synthesized audio cues',()=>{
 for(const kind of ['battle-start','countdown','rps-rock','rps-scissors','rps-paper','rps-reveal','timeout','assist','special-ready','hit-dealt','hit-received','tie','special','ko','win','loss']){
  assert.ok(audio.includes("kind==='"+kind+"'"),kind+' missing');
 }
});
test('formal battle route wires gesture and impact sounds',()=>{
 for(const cue of ["'battle-start'","'countdown'","'rps-'+move","'rps-reveal'","'hit-dealt'","'hit-received'","'assist'","'special-ready'","'ko'"]){
  assert.ok(battle.includes(cue),cue+' missing from formal battle');
 }
});
test('battle audio remains opt-in and stops on hidden page',()=>{
 assert.match(battle,/if\(soundReady&&soundEnabled&&volume>0&&!document\.hidden/);
 assert.match(battle,/document\.addEventListener\?\.\('visibilitychange',\(\)=>\{/);
 assert.match(battle,/if\s*\(document\.hidden\)\s*\{\s*stopSound\(\);\s*return;\s*\}/);
});
