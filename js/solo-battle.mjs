import {BATTLE_MODES,createSingleBattle,compareHands} from './battle-modes-engine.mjs';
import {specialMoveFor} from './battle-special-moves.mjs';
import {insectSpecies} from './battle-insect-species.mjs';
export const SERAPH='創世の白蝶・アルバセラフ';
export const VALZENOX='蝕月甲帝ヴァルゼノクス';
const isValzenox=card=>(card?.name??card?.id)===VALZENOX && card?.rarity==='LR';
export const SOLO_TURN_MS=10_000;
export const READY_MS=2000;
export const BATTLE_MS=1000;
const base=Object.freeze({N:[100,20,8],R:[125,26,10],SR:[155,34,13],SSR:[190,44,17],LR:[260,65,25]});
const tiers=['N','R','SR','SSR'];
// Owner-approved species caps. These are raw stat-budget gains at Lv.100,
// selected so the existing rounded power scale caps at N155/R190/SR235/SSR300.
// Early duplicate growth is slightly faster; all power remains monotonic.
const maxGain=Object.freeze({N:28,R:35,SR:45,SSR:71,LR:0});
export const SPECIES_POWER_CAPS=Object.freeze({N:155,R:190,SR:235,SSR:300,LR:300});
export function fixedCombatRarity(card,catalogue=globalThis.window){
 const key=card?.name??card?.id, known=catalogue?.mushiverseCardDisplayRarity?.(card)
   ??catalogue?.mushiverseClassicCard?.(key)?.rarity
   ??catalogue?.mushiverseArchivedCard?.(key)?.rarity
   ??catalogue?.mushiverseOriginalCard?.(key)?.rarity
   ??catalogue?.mushiverseOriginalCardById?.(key)?.rarity
   ??(Array.isArray(catalogue?.mushiverseGachaCatalogue)?catalogue.mushiverseGachaCatalogue.find(row=>row[0]===key)?.[1]:undefined);
 const valid=t=>Object.hasOwn(base,t);
 if(key===SERAPH&&card?.rarity==='LR')return 'LR';
 // baseRarity is supplied by the trusted Edge adapter using a fixed card ID.
 return valid(known)?known:valid(card?.baseRarity)?card.baseRarity:valid(card?.rarity)?card.rarity:'N';
}
function statGrowth(tier,level){
 const values=base[tier],ratio=(level-1)/99;
 const gain=Math.round(maxGain[tier]*(1-Math.pow(1-ratio,1.35)));
 const weights=[Math.round(values[0]*.30),Math.round(values[1]*.25),Math.round(values[2]*.20)];
 const total=weights.reduce((a,b)=>a+b,0),added=[0,0,0];
 // Allocate each gained point once using cumulative proportional deficits.
 // No individual base stat loses a point at a later duplicate level.
 for(let i=1;i<=gain;i++){
  let k=0;for(let j=1;j<3;j++)if(weights[j]*i-added[j]*total>weights[k]*i-added[k]*total)k=j;
  added[k]++;
 }
 return values.map((v,i)=>v+added[i]);
}

export const isAssist=c=>c?.name===SERAPH&&c?.rarity==='LR';
const copies=c=>Number.isSafeInteger(c?.copies)?Math.max(1,c.copies):1;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const hash=(s)=>Array.from(String(s??'')).reduce((n,c)=>Math.imul(n^c.codePointAt(0),16777619)>>>0,2166136261);
const styles=Object.freeze([
 {key:'attack',ja:'攻撃型',en:'Attacker'},
 {key:'guard',ja:'防御型',en:'Defender'},
 {key:'balance',ja:'バランス型',en:'Balanced'}
]);
const effects=Object.freeze([
 {key:'burst',ja:'猛攻',en:'Burst'},
 {key:'shield',ja:'守護',en:'Shield'},
 {key:'heal',ja:'回復',en:'Recovery'},
 {key:'pierce',ja:'貫通',en:'Piercing'}
]);
export function soloProfile(card){
 const id=String(card?.name??card?.id??'');
 if(isValzenox(card))return {...styles[0],variation:0,effect:{...effects[3],magnitude:80,jaDetail:'相手防御を無視 80%',enDetail:'Defense ignored 80%'}};
 const value=hash(id), style=styles[value%styles.length], effect=effects[(value>>>7)%effects.length];
 const variation=(value>>>11)%4, magnitude=effect.key==='burst'?30+variation*5:effect.key==='shield'?25+variation*5:effect.key==='heal'?8+variation*2:60+variation*10;
 const suffix=effect.key==='burst'?['ダメージ','Damage']:effect.key==='shield'?['次の被ダメージ','Next damage']:effect.key==='heal'?['最大HP回復','Max HP restored']:['相手防御を無視','Defense ignored'];
 return {...style,effect:{...effect,magnitude,jaDetail:suffix[0]+' '+(effect.key==='burst'?'+':effect.key==='shield'?'−':'')+magnitude+'%',enDetail:suffix[1]+' '+(effect.key==='burst'?'+':effect.key==='shield'?'−':'')+magnitude+'%'},variation};
}
export function soloCardStats(card){
 if(isValzenox(card))return {hp:250,attack:76,defense:24,level:1,power:300};
 const tier=fixedCombatRarity(card),level=tier==='LR'?1:Math.min(100,copies(card));
 const [hp,attack,defense]=statGrowth(tier,level);
 const basic={hp,attack,defense,level};
 const profile=soloProfile(card);
 // Redistribute the rarity/level budget; same rarity and level still have equal displayed total power.
 let attackDelta=0,defenseDelta=0;
 if(profile.key==='attack'){attackDelta=Math.round(basic.attack*.20)+profile.variation;defenseDelta=-Math.max(1,Math.floor(basic.defense*.15))}
 else if(profile.key==='guard'){attackDelta=-Math.max(1,Math.floor(basic.attack*.11));defenseDelta=Math.round(basic.defense*.45)+profile.variation}
 else{attackDelta=profile.variation-1;defenseDelta=1-(profile.variation%3)}
 const result={...basic,hp:basic.hp-attackDelta-defenseDelta,attack:basic.attack+attackDelta,defense:basic.defense+defenseDelta};
 const points=result.hp+result.attack+result.defense;
 return {...result,power:clamp(Math.round((130+(points-128)*170/194)/5)*5,0,SPECIES_POWER_CAPS[tier])};
}
export function soloMove(card,catalogue=globalThis.window){
 const name=String(card?.name??card?.id??'');
 if(isValzenox(card))return Object.freeze({...specialMoveFor({id:name,trait:1,rarity:'LR',species:'stag'}),name:'月蝕断',en:'Eclipse Cleave',description:'三日月の大アゴで相手の防御を貫く',effect:soloProfile(card).effect});
 const stats=Array.isArray(card?.stats)?card.stats:[0,0,0];
 const trait=name===SERAPH?3:stats.indexOf(Math.max(...stats));
 return Object.freeze({...specialMoveFor({name,id:name,rarity:card?.rarity,trait:card?.trait??trait,species:insectSpecies({...card,id:name},catalogue)}),effect:soloProfile(card).effect});
}
// A boss is an existing catalogue insect with higher rarity/duplicate level, not a new card or currency.
export function chooseSoloOpponent(card,opponents,{boss=false,difficulty=1,random=Math.random}={}){
 const available=opponents.filter(c=>c&&!isAssist(c)&&c.name!==card.name);
 const pool=available.length?available:opponents.filter(c=>c&&!isAssist(c));
 if(!pool.length)return null;
 const rank=Math.max(0,tiers.indexOf(fixedCombatRarity(card)));
 const target=clamp(rank+(boss?1:difficulty===0?-1:difficulty===3?1:0),0,3);
 const exact=pool.filter(c=>tiers.indexOf(fixedCombatRarity(c))===target);
 const minDistance=Math.min(...pool.map(c=>Math.abs(tiers.indexOf(fixedCombatRarity(c))-target)));
 const choices=exact.length?exact:pool.filter(c=>Math.abs(tiers.indexOf(fixedCombatRarity(c))-target)===minDistance);
 const selected=choices[Math.min(choices.length-1,Math.floor(clamp(Number(random())||0,0,.999999)*choices.length))];
 return {...selected,copies:boss?clamp(copies(card)+25,1,100):1,boss};
}
export function createSoloBattle(own,opponent,{assist=false,boss=false}={}){
 if(!own||!opponent||isAssist(own)||isAssist(opponent))throw new Error('Select one combat insect');
 const fighter=c=>{
   const stats=soloCardStats(c),move=soloMove(c),profile=soloProfile(c);
   return {id:String(c.name??c.id),...(isValzenox(c)?{edition:c.edition}:{}),hp:stats.hp,attack:stats.attack,defense:stats.defense,
    speed:0,trait:move.key,rarity:c.rarity,element:null,species:insectSpecies({...c,id:c.name}),power:stats.power,level:stats.level,profile:profile.key,effect:profile.effect,shield:0};
 };
 const a=fighter(own),b=fighter(opponent);
 const game=createSingleBattle(a,b,BATTLE_MODES.STRATEGY,0);
 for(const [side,card] of [['player',a],['cpu',b]]){
   Object.assign(game[side][0],card,{maxHp:card.hp});
 }
 game.assist=assist===true;game.boss=boss===true;game.damageDealt=0;game.damageTaken=0;
 if(game.assist){game.player[0].attack*=2;game.player[0].defense*=3;}
 return game;
}
export function lockSoloHand(current,hand){
 return current||(['rock','scissors','paper'].includes(hand)?hand:null);
}
// Solo-only rule: defense genuinely reduces damage; a named special changes the winning insect's effect.
// Legacy team engines and saved decks are unaffected. All effects are bounded; ties never deal damage.
export function resolveSoloRound(game,hand,foe,{special=false,cpuSkill=false,automatic=false}={}){
 if(!game||game.winner||game.player?.length!==1||game.cpu?.length!==1)throw new Error('Battle already finished or invalid');
 const outcome=compareHands(hand,foe);
 const player=[{...game.player[0]}],cpu=[{...game.cpu[0]}];
 const actor=outcome===1?player[0]:outcome===-1?cpu[0]:null;
 const target=outcome===1?cpu[0]:outcome===-1?player[0]:null;
 let damage=0,before=0,after=0,used=false,healed=0,blocked=0,effect=null;
 if(!outcome){player[0].gauge=clamp(player[0].gauge+10,0,100);cpu[0].gauge=clamp(cpu[0].gauge+10,0,100);}
 else{
  before=target.hp;
  used=(outcome===1?special:cpuSkill)===true&&actor.gauge>=100;
  effect=used?actor.effect:null;
  const defenseFactor=effect?.key==='pierce'?1-effect.magnitude/100:1;
  let raw=Math.max(1,actor.attack-target.defense*.42*defenseFactor);
  if(used)raw*=1.20+(effect.key==='burst'?effect.magnitude/100:0);
  const cap=Math.max(1,Math.floor(target.maxHp*(used ? .32 : .24)));
  const floor=Math.max(1,Math.floor(target.maxHp*(used ? .12 : .07)));
  const preShield=clamp(Math.round(raw),floor,cap);
  damage=Math.min(before,Math.max(1,Math.round(preShield*(1-(target.shield||0)/100))));
  blocked=target.shield?Math.max(0,Math.min(before,preShield)-damage):0;
  target.shield=0;
  target.hp=after=before-damage;
  if(effect?.key==='shield')actor.shield=effect.magnitude;
  if(effect?.key==='heal'){healed=Math.min(actor.maxHp-actor.hp,Math.round(actor.maxHp*effect.magnitude/100));actor.hp+=healed;}
  actor.gauge=used?0:clamp(actor.gauge+34,0,100);
  target.gauge=clamp(target.gauge+15,0,100);
 }
 const winner=cpu[0].hp===0?'player':player[0].hp===0?'cpu':null;
 const event={turn:game.turn+1,playerHand:hand,cpuHand:foe,outcome,damage,before,after,skillUsed:used,kind:!outcome?'tie':used?'special':'attack',winner,playerIndex:0,cpuIndex:0,knockout:!!target&&target.hp===0,automatic,effect:effect?.key??null,healed,blocked};
 return {...game,player,cpu,turn:event.turn,winner,damageDealt:(game.damageDealt||0)+(outcome===1?damage:0),damageTaken:(game.damageTaken||0)+(outcome===-1?damage:0),history:[...game.history.slice(-79),event]};
}

// Describe matchup using the real normal-damage calculation, not an invented
// element bonus. This is a preview only; special effects and hands decide play.
export function soloNormalMatchup(own,opponent,options={}){
 const game=createSoloBattle(own,opponent,options);
 const playerDamage=resolveSoloRound(game,'rock','scissors').history.at(-1).damage;
 const enemyDamage=resolveSoloRound(game,'scissors','rock').history.at(-1).damage;
 const playerHits=Math.ceil(game.cpu[0].maxHp/playerDamage);
 const enemyHits=Math.ceil(game.player[0].maxHp/enemyDamage);
 return {playerHits,enemyHits,playerDamage,enemyDamage,
  advantage:playerHits<enemyHits?'favorable':playerHits>enemyHits?'unfavorable':'even'};
}

// Onboarding only: a four-step lesson, not a competitive match. The ordinary
// solver and catalogue stats above are deliberately untouched.
const GUIDED_HANDS=['rock','scissors','paper'];
const GUIDED_BEATS={rock:'scissors',scissors:'paper',paper:'rock'};
export function createGuidedTutorialBattle(own,opponent){
 const game=createSoloBattle(own,opponent);
 game.guidedTutorial=true;
 Object.assign(game.cpu[0],{hp:60,maxHp:60,power:65,attack:1,defense:1,gauge:0});
 return game;
}
export function guidedTutorialStep(game){
 if(!game?.guidedTutorial||game.winner||game.turn<0||game.turn>3)return null;
 const hand=GUIDED_HANDS[game.turn]??GUIDED_HANDS[game.player[0].trait]??'rock';
 return {hand,cpuHand:GUIDED_BEATS[hand],special:game.turn===3};
}
// A practice attempt reveals both hands and the real RPS result without
// settling damage, advancing the turn or changing any persisted record.
export function guidedTutorialAttempt(game,hand,{special=false}={}){
 const step=guidedTutorialStep(game);
 if(!step||!GUIDED_HANDS.includes(hand))return null;
 const outcome=compareHands(hand,step.cpuHand);
 const needsSpecial=step.special&&(!special||game.player[0].gauge!==100);
 return {playerHand:hand,cpuHand:step.cpuHand,outcome,needsSpecial,accepted:outcome===1&&!needsSpecial};
}
export function resolveGuidedTutorialRound(game,hand,{special=false,automatic=false}={}){
 const step=guidedTutorialStep(game);
 // Errors and timeouts are a retry, never a combat round.
 if(!step||automatic||!guidedTutorialAttempt(game,hand,{special})?.accepted)return game;
 const player=[{...game.player[0]}],cpu=[{...game.cpu[0]}];
 const before=cpu[0].hp,damage=step.special?before:Math.min(before-1,15);
 cpu[0].hp=before-damage;
 player[0].gauge=step.special?0:Math.min(100,player[0].gauge+34);
 const winner=step.special?'player':null;
 const event={turn:game.turn+1,playerHand:hand,cpuHand:step.cpuHand,outcome:1,damage,before,after:cpu[0].hp,
  skillUsed:step.special,kind:step.special?'special':'attack',winner,playerIndex:0,cpuIndex:0,knockout:step.special,
  automatic:false,effect:step.special?player[0].effect.key:null,healed:0,blocked:0};
 return {...game,player,cpu,turn:event.turn,winner,damageDealt:game.damageDealt+damage,damageTaken:0,history:[...game.history,event]};
}
