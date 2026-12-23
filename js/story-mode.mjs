// 100-stage story mode. Client-side preview only; wallet awards require verified server-side completion.
import {practiceLevel} from './solo-progress.mjs';
export const STORY_CHAPTERS=Object.freeze([{"number":1,"title":"深緑の森","slug":"forest"},{"number":2,"title":"月影の湿地","slug":"swamp"},{"number":3,"title":"灼熱の火山","slug":"volcano"},{"number":4,"title":"風鳴る峡谷","slug":"canyon"},{"number":5,"title":"氷晶の雪原","slug":"snow"},{"number":6,"title":"古代の遺跡","slug":"ruins"},{"number":7,"title":"雷鳴の高原","slug":"thunder"},{"number":8,"title":"幻光の洞窟","slug":"cave"},{"number":9,"title":"天空の樹海","slug":"sky"},{"number":10,"title":"創世の聖域","slug":"sanctuary"}]);
const earlyTitles=["森の入口","樹液の争奪戦","夜のクワガタ","森の番人","最初のボス"];
const encounterTitles=['新たな足跡','縄張り争い','不意の襲撃','強敵の気配','試練の道','猛者との遭遇','逆襲の一手','最後の関門','決戦前夜','章の守護者'];
export const STORY_STAGES=Object.freeze(Array.from({length:100},(_,i)=>{
 const number=i+1,chapter=Math.floor(i/10)+1,step=i%10+1,boss=step===10;
 const title=number<=5?earlyTitles[number-1]:boss?STORY_CHAPTERS[chapter-1].title+'のボス':encounterTitles[step-1];
 // Keep original first five IDs so previously recorded progress remains readable.
 const id=number<=5?'forest-0'+number:STORY_CHAPTERS[chapter-1].slug+'-'+String(step).padStart(2,'0');
 const level=number<=5?[1,2,3,5,7][i]:Math.min(90,Math.max(7,Math.floor((number-1)*.9)+1));
 const xp=number<=5?[20,25,30,40,60][i]:30+number*3+(boss?30:0);
 const firstCoins=number<=5?[5,7,10,15,25][i]:Math.min(50,5+Math.floor(number/5)*2+(boss?10:0));
 const replayCoins=number<=5?[1,1,2,2,3][i]:Math.min(3,1+Math.floor(number/35));
 return Object.freeze({id,number,chapter,step,title,level,xp,firstCoins,replayCoins,boss});
}));
const STAGE_BY_ID=new Map(STORY_STAGES.map(s=>[s.id,s]));
export function normalizeStoryProgress(value){
 const cleared=Array.isArray(value?.cleared)?value.cleared.filter(id=>STAGE_BY_ID.has(id)):[];
 return {cleared:[...new Set(cleared)]};
}
export function storyStageStatus(stage,progress,xp){
 const canonical=STAGE_BY_ID.get(stage?.id);
 if(!canonical)return 'unknown';
 const done=new Set(normalizeStoryProgress(progress).cleared);
 if(done.has(canonical.id))return 'cleared';
 if(practiceLevel(xp)<canonical.level)return 'level-locked';
 if(canonical.number>1&&!done.has(STORY_STAGES[canonical.number-2].id))return 'stage-locked';
 return 'available';
}
export function storyRewardPreview(stage,progress){
 const canonical=STAGE_BY_ID.get(stage?.id);
 if(!canonical)return null;
 const first=!normalizeStoryProgress(progress).cleared.includes(canonical.id);
 return {coins:first?canonical.firstCoins:canonical.replayCoins,xp:canonical.xp,first};
}
// Never trust a local victory event to grant coins. The server must authenticate the user,
// validate the battle result and stage progression, and deduplicate the unique battle ID.
export function storyCompletionRequest(stageId,battleId){
 if(!STAGE_BY_ID.has(stageId))throw new Error('Unknown story stage');
 if(typeof battleId!=='string'||!/^[a-zA-Z0-9_-]{8,128}$/.test(battleId))throw new Error('Invalid battle ID');
 return {stageId,battleId};
}
