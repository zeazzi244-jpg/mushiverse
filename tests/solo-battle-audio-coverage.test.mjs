import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {officialBattleAudioCues} from '../js/battle-motion.js';
const sfx=readFileSync('js/battle-sfx.mjs','utf8'),page=readFileSync('js/battle-v1-preview.mjs','utf8');
test('formal solo rounds use existing distinct hit cues and never unsupported hit',()=>{
 for(const outcome of [-1,0,1])for(const skillUsed of [false,true]){
  const cues=officialBattleAudioCues({outcome,skillUsed,automatic:true,knockout:!!outcome,winner:outcome>0?'player':outcome<0?'cpu':null},{durationMs:720,assisted:true});
  for(const cue of cues){assert.ok(sfx.includes("kind==='"+cue.kind+"'"),cue.kind);assert.ok(cue.level>0&&cue.level<=2.5);}
  if(outcome&&!skillUsed){assert.ok(cues.some(x=>x.kind===(outcome===1?'hit-dealt':'hit-received')));assert.ok(!cues.some(x=>x.kind==='hit'));}
  if(outcome){const contact=cues.find(x=>x.kind=== (skillUsed?'special':outcome===1?'hit-dealt':'hit-received'));assert.ok(cues.find(x=>x.kind==='ko').delay>contact.delay);assert.ok(cues.at(-1).delay>cues.find(x=>x.kind==='ko').delay);}
 }
 assert.match(page,/officialBattleAudioCues\(impact/);
 assert.doesNotMatch(page,/battleSfx\([^\n]*\?'special':'hit'/);
});
test('countdown is emitted only on decrement and hand tap uses existing rps cue',()=>{
 assert.match(page,/seconds<lastTickSeconds\)battleSfx\('countdown'/);
 assert.match(page,/battleSfx\('rps-'\+value\)/);
 assert.match(page,/battleSfx\('battle-start'\)/);
});
test('local ordinary reward follows same active-play threshold as XP and story',()=>{
 assert.match(page,/else if\(manualEnough\)\{const granted=saveWinReward/);
 assert.match(page,/manualTurns<Math\.ceil\(game\.turn\/2\)/);
});
