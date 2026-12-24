// 100-stage story mode. Device-local rewards never touch account or purchased wallets.
import {practiceLevel} from './solo-progress.mjs';
export const STORY_CHAPTERS=Object.freeze([{"number":1,"title":"深緑の森","slug":"forest"},{"number":2,"title":"月影の湿地","slug":"swamp"},{"number":3,"title":"灼熱の火山","slug":"volcano"},{"number":4,"title":"風鳴る峡谷","slug":"canyon"},{"number":5,"title":"氷晶の雪原","slug":"snow"},{"number":6,"title":"古代の遺跡","slug":"ruins"},{"number":7,"title":"雷鳴の高原","slug":"thunder"},{"number":8,"title":"幻光の洞窟","slug":"cave"},{"number":9,"title":"天空の樹海","slug":"sky"},{"number":10,"title":"創世の聖域","slug":"sanctuary"}]);
const earlyTitles=["森の入口","樹液の争奪戦","夜のクワガタ","森の番人","森の関門"];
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
 const done=new Set(cleared),contiguous=[];
 for(const stage of STORY_STAGES){if(!done.has(stage.id))break;contiguous.push(stage.id);}
 const settled=Array.isArray(value?.settled)?[...new Set(value.settled.filter(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{8,128}$/.test(id)))].slice(-200):[];
 return {cleared:contiguous,settled};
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

export const storyStageById=id=>STAGE_BY_ID.get(id)??null;
export const storyWalletKey=owner=>'mushiverse-v77-game:'+(owner?'user:'+owner:'guest');
export function readStoryProgress(storage,key){
 try{return normalizeStoryProgress(JSON.parse(storage.getItem(key)??'{}')?.storyProgress);}
 catch{return normalizeStoryProgress(null);}
}
export function storyOpponent(stage,opponents){
 const canonical=storyStageById(stage?.id);if(!canonical)return null;
 const pool=(Array.isArray(opponents)?opponents:[]).filter(c=>c&&c.rarity!=='LR'&&typeof c.name==='string');
 const available=pool;
 if(!available.length)return null;
 const tiers=['N','R','SR','SSR'],rank=Math.min(3,Math.floor((canonical.number-1)/25)+(canonical.boss?1:0));
 const candidates=available.filter(c=>tiers.indexOf(c.rarity)===rank);
 const choices=candidates.length?candidates:available.filter(c=>Math.abs(tiers.indexOf(c.rarity)-rank)===Math.min(...available.map(v=>Math.abs(tiers.indexOf(v.rarity)-rank))));
 choices.sort((a,b)=>a.name.localeCompare(b.name,'ja'));
 const enemy=choices[(canonical.number-1)%choices.length];
 return {...enemy,copies:Math.min(100,Math.max(1,canonical.number+(canonical.boss?10:0))),boss:canonical.boss};
}
// Clear state and free device coins are one local-storage write. Account
// and purchased balances are never modified and LR eligibility never changes.
export function settleStoryVictory(storage,key,{stageId,battleId,winner,manualTurns,totalTurns,xp,eligible}={}){
 const stage=storyStageById(stageId);
 if(!stage||eligible!==true||winner!=='player'||!Number.isSafeInteger(totalTurns)||totalTurns<1||
    !Number.isSafeInteger(manualTurns)||manualTurns<Math.ceil(totalTurns/2)||manualTurns>totalTurns)return null;
 storyCompletionRequest(stageId,battleId);
 const raw=JSON.parse(storage.getItem(key)??'{}');
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid wallet');
 if(raw.storyProgress!=null&&(!raw.storyProgress||typeof raw.storyProgress!=='object'||Array.isArray(raw.storyProgress)||
    ('cleared' in raw.storyProgress&&!Array.isArray(raw.storyProgress.cleared))||('settled' in raw.storyProgress&&!Array.isArray(raw.storyProgress.settled))))throw Error('Invalid saved story progression');
 const progress=normalizeStoryProgress(raw.storyProgress);
 if(progress.settled.includes(battleId))return null;
 const state=storyStageStatus(stage,progress,xp);
 if(!['available','cleared'].includes(state))return null;
 const reward=storyRewardPreview(stage,progress),balance=Number(raw.coins??0);
 if(!Number.isSafeInteger(balance)||balance<0||balance>Number.MAX_SAFE_INTEGER-reward.coins)throw Error('Invalid balance');
 const next=normalizeStoryProgress({cleared:[...progress.cleared,stage.id],settled:[...progress.settled,battleId]});
 storage.setItem(key,JSON.stringify({...raw,coins:balance+reward.coins,storyProgress:next}));
 return {...reward,stage,next,complete:next.cleared.length===100};
}
