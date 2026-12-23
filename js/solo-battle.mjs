import {BATTLE_MODES,createSingleBattle,resolveTurn} from './battle-modes-engine.mjs';
import {specialMoveFor} from './battle-special-moves.mjs';
import {insectSpecies} from './battle-insect-mesh.mjs';
export const SERAPH='創世の白蝶・アルバセラフ';
export const SOLO_TURN_MS=20_000;
export const READY_MS=2000;
export const BATTLE_MS=1000;
const base=Object.freeze({N:[100,20,8],R:[125,26,10],SR:[155,34,13],SSR:[190,44,17],LR:[260,65,25]});
export const isAssist=c=>c?.name===SERAPH&&c?.rarity==='LR';
const copies=c=>Number.isSafeInteger(c?.copies)?Math.max(1,c.copies):1;
export function soloCardStats(card){
 const [hp,attack,defense]=base[card?.rarity]??base.N;
 const level=card?.rarity==='LR'?1:Math.min(100,copies(card)),ratio=(level-1)/99;
 const result={hp:hp+Math.round(hp*.30*ratio),attack:attack+Math.round(attack*.25*ratio),defense:defense+Math.round(defense*.20*ratio),level};
 const points=result.hp+result.attack+result.defense;
 return {...result,power:Math.max(0,Math.min(300,Math.round((130+(points-128)*170/194)/5)*5))};
}
export function soloMove(card,catalogue=globalThis.window){
 const name=String(card?.name??card?.id??'');
 const stats=Array.isArray(card?.stats)?card.stats:[0,0,0];
 const trait=name===SERAPH?3:stats.indexOf(Math.max(...stats));
 return specialMoveFor({name,id:name,rarity:card?.rarity,trait:card?.trait??trait,species:insectSpecies({...card,id:name},catalogue)});
}
export function createSoloBattle(own,opponent,{assist=false}={}){
 if(!own||!opponent||isAssist(own)||isAssist(opponent))throw new Error('Select one combat insect');
 const fighter=c=>{
   const stats=soloCardStats(c), move=soloMove(c);
   return {id:String(c.name??c.id),hp:stats.hp,attack:stats.attack,defense:stats.defense,
    speed:0,trait:move.key,rarity:c.rarity,element:null,species:insectSpecies({...c,id:c.name}),power:stats.power,level:stats.level};
 };
 const a=fighter(own),b=fighter(opponent);
 // Legacy team modes retain their established budgets; solo uses the rarity/level card stats.
 const game=createSingleBattle(a,b,BATTLE_MODES.STRATEGY,0);
 for(const [side,card] of [['player',a],['cpu',b]]){
   Object.assign(game[side][0],card,{maxHp:card.hp});
 }
 game.assist=assist===true;
 if(game.assist){game.player[0].attack*=2;game.player[0].defense*=3;}
 return game;
}
// Retain one hand locked; CPU hand is preselected and the outcome is not revealed early.
export function lockSoloHand(current,hand){
 return current||(['rock','scissors','paper'].includes(hand)?hand:null);
}
export function resolveSoloRound(game,hand,foe,{special=false,cpuSkill=false,automatic=false}={}){
 return resolveTurn(game,hand,foe,{playerSkill:special,cpuSkill,automatic,elementMultiplier:1});
}
