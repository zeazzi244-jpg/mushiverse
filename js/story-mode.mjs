// Story mode progression rules. Pure functions; never grant spendable coins client-side.
// Award coins only from a server-authoritative, idempotent completion endpoint.
import {practiceLevel} from './solo-progress.mjs';
export const STORY_STAGES=Object.freeze([
  {id:'forest-01',title:'森の入口',level:1,firstCoins:5,replayCoins:1,xp:20},
  {id:'forest-02',title:'樹液の争奪戦',level:2,firstCoins:7,replayCoins:1,xp:25},
  {id:'forest-03',title:'夜のクワガタ',level:3,firstCoins:10,replayCoins:2,xp:30},
  {id:'forest-04',title:'森の番人',level:5,firstCoins:15,replayCoins:2,xp:40},
  {id:'forest-05',title:'最初のボス',level:7,firstCoins:25,replayCoins:3,xp:60,boss:true}
]);
export function normalizeStoryProgress(value){
 const cleared=Array.isArray(value?.cleared)?value.cleared.filter(id=>STORY_STAGES.some(s=>s.id===id)):[];
 return {cleared:[...new Set(cleared)]};
}
export function storyStageStatus(stage,progress,xp){
 const index=STORY_STAGES.findIndex(s=>s.id===stage?.id);
 if(index<0)return 'unknown';
 const done=normalizeStoryProgress(progress).cleared;
 if(done.includes(stage.id))return 'cleared';
 if(practiceLevel(xp)<stage.level)return 'level-locked';
 if(index>0&&!done.includes(STORY_STAGES[index-1].id))return 'stage-locked';
 return 'available';
}
export function storyRewardPreview(stage,progress){
 if(!STORY_STAGES.some(s=>s.id===stage?.id))return null;
 const first=!normalizeStoryProgress(progress).cleared.includes(stage.id);
 return {coins:first?stage.firstCoins:stage.replayCoins,xp:stage.xp,first};
}
// Never call this from unverified local battle results. Server must validate the win,
// account identity, stage, and unique battle ID before changing wallet balances.
export function storyCompletionRequest(stageId,battleId){
 if(!STORY_STAGES.some(s=>s.id===stageId))throw new Error('Unknown story stage');
 if(typeof battleId!=='string'||!/^[a-zA-Z0-9_-]{8,128}$/.test(battleId))throw new Error('Invalid battle ID');
 return {stageId,battleId};
}
