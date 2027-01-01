import test from 'node:test';
import assert from 'node:assert/strict';
import {STORY_STAGES,STORY_CHAPTERS,storyStageStatus,storyOpponent,readStoryProgress,settleStoryVictory,normalizeStoryProgress,storyWalletKey} from '../js/story-mode.mjs';
const storage=()=>{const items=new Map();return {getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)}};
const victory=(stage,id,xp=100000)=>({stageId:stage.id,battleId:'battle-'+id,winner:'player',manualTurns:4,totalTurns:5,xp,eligible:true});
test('110 sequential floors, 11 distinct bosses, increasing deterministic enemy difficulty; LR never fights',()=>{
 assert.equal(STORY_CHAPTERS.length,11);assert.equal(STORY_STAGES.length,110);assert.equal(new Set(STORY_STAGES.map(s=>s.id)).size,110);
 assert.deepEqual(STORY_STAGES.filter(s=>s.boss).map(s=>s.number),[10,20,30,40,50,60,70,80,90,100,110]);
 const opponents=['N','R','SR','SSR','LR'].map(rarity=>({name:rarity,rarity,stats:[100,50,50]}));
 assert.equal(storyOpponent(STORY_STAGES[0],opponents).rarity,'N');
 assert.equal(storyOpponent(STORY_STAGES[99],opponents).rarity,'SSR');
 for(const stage of STORY_STAGES){const enemy=storyOpponent(stage,opponents);assert.notEqual(enemy.rarity,'LR');assert.ok(enemy.copies>=1&&enemy.copies<=100);assert.deepEqual(enemy,storyOpponent(stage,opponents));}
});
test('real clear and coin award can advance each of 110 floors, both stored atomically, preserving cards and paid data',()=>{
 const db=storage(),key=storyWalletKey('a');db.setItem(key,JSON.stringify({coins:24,cards:[{name:'insect'}],tickets:4,srPity:14,ssrPity:22,freeCoinGrantV1:true}));let expected=24;
 assert.equal(storyStageStatus(STORY_STAGES[1],readStoryProgress(db,key),0),'level-locked');
 assert.equal(settleStoryVictory(db,key,victory(STORY_STAGES[1],'locked')),null);
 for(const stage of STORY_STAGES){
  const award=settleStoryVictory(db,key,victory(stage,stage.number));
  assert.ok(award);expected+=stage.firstCoins;
  assert.equal(award.next.cleared.length,stage.number);
  assert.equal(award.complete,stage.number===100);
  assert.equal(settleStoryVictory(db,key,victory(stage,stage.number)),null,'duplicate event');
 }
 const saved=JSON.parse(db.getItem(key));assert.equal(saved.coins,expected);assert.deepEqual(saved.cards,[{name:'insect'}]);assert.equal(saved.tickets,4);assert.equal(saved.srPity,14);assert.equal(saved.ssrPity,22);assert.equal(saved.freeCoinGrantV1,true);
 assert.deepEqual(readStoryProgress(db,storyWalletKey('other')).cleared,[]);
 const replay=settleStoryVictory(db,key,victory(STORY_STAGES[0],'replay'));
 assert.equal(replay.first,false);assert.equal(replay.coins,STORY_STAGES[0].replayCoins);assert.equal(replay.next.cleared.length,110);
});
test('no award for defeat, automation, demo, malformed progress or locked floors; write failure cannot clear or grant',()=>{
 const db=storage(),key=storyWalletKey('a');db.setItem(key,JSON.stringify({coins:0,cards:[]}));
 const request=victory(STORY_STAGES[0],'invalid');
 for(const patch of [{winner:'cpu'},{manualTurns:0},{manualTurns:2},{eligible:false},{stageId:'bad'}])assert.equal(settleStoryVictory(db,key,{...request,...patch}),null);
 assert.equal(JSON.parse(db.getItem(key)).coins,0);
 assert.deepEqual(normalizeStoryProgress({cleared:[STORY_STAGES[99].id]}).cleared,[]);
 assert.throws(()=>settleStoryVictory({getItem:db.getItem,setItem(){throw Error('quota')}},key,request));
 assert.equal(JSON.parse(db.getItem(key)).coins,0);
});

test('old chapter-ten save resumes at the first echo stage',()=>{
 const old={cleared:STORY_STAGES.slice(0,100).map(stage=>stage.id)};
 assert.equal(old.cleared.at(-1),'sanctuary-10');
 assert.equal(storyStageStatus(STORY_STAGES[100],old,100000),'available');
 assert.equal(storyStageStatus(STORY_STAGES[101],old,100000),'stage-locked');
 assert.equal(storyStageStatus(STORY_STAGES[100],{cleared:old.cleared.slice(0,99)},100000),'stage-locked');
});
