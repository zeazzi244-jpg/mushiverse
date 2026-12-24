import test from 'node:test';
import assert from 'node:assert/strict';
import {readSoloProgress,readSoloProgressForWrite,awardSoloProgress} from '../js/solo-progress.mjs';
import {settleStoryVictory} from '../js/story-mode.mjs';
const option={winner:'player',cardName:'fixture',eligible:true};
test('corrupt practice XP can be shown as unavailable but must not be replaced by a new win',()=>{
 for(const raw of ['{oops','[]','{"xp":"bad"}','{"xp":90,"cards":{"x":{"xp":-1}}}']){
  let writes=0;const storage={getItem:()=>raw,setItem(){writes++}};
  assert.ok(Number.isSafeInteger(readSoloProgress(storage,'fixture').xp));
  assert.throws(()=>{const award=awardSoloProgress(readSoloProgressForWrite(storage,'fixture'),option);storage.setItem('fixture',JSON.stringify(award.next));});
  assert.equal(writes,0);
 }
 assert.equal(awardSoloProgress(readSoloProgressForWrite({getItem:()=>null},'fixture'),option).next.xp,30);
});
test('malformed story progress cannot overwrite existing coins/cards with reward',()=>{
 const raw=JSON.stringify({coins:100,cards:[{name:'fixture'}],storyProgress:{cleared:'corrupt'}});
 let writes=0;const storage={getItem:()=>raw,setItem(){writes++}};
 assert.throws(()=>settleStoryVictory(storage,'fixture',{stageId:'forest-01',battleId:'test-123456',winner:'player',manualTurns:2,totalTurns:2,xp:0,eligible:true}),/Invalid saved story progression/);
 assert.equal(writes,0);assert.equal(storage.getItem(),raw);
});
