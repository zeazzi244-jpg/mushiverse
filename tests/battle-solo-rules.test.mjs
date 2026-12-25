import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {soloCardStats,soloProfile,soloMove,chooseSoloOpponent,createSoloBattle,resolveSoloRound,lockSoloHand,SOLO_TURN_MS,READY_MS,BATTLE_MS,SERAPH,soloNormalMatchup,specialAffinity} from '../js/solo-battle.mjs';
import {speciesStrikeFrames} from '../js/battle-motion.js';
const card=(name,rarity='N',copies=1)=>({name,rarity,copies,stats:[7,4,3]});
test('one insect per side, one KO, wins damage only loser, ties deal no damage',()=>{
 let game=createSoloBattle(card('甲'),card('乙','SSR'));
 assert.equal(game.player.length,1);assert.equal(game.cpu.length,1);
 assert.equal(SOLO_TURN_MS,10_000);assert.equal(READY_MS+BATTLE_MS,3000);
 const tie=resolveSoloRound(game,'rock','rock');assert.equal(tie.cpu[0].hp,game.cpu[0].hp);assert.equal(tie.player[0].hp,game.player[0].hp);
 const win=resolveSoloRound(game,'rock','scissors');assert.equal(win.player[0].hp,game.player[0].hp);assert.ok(win.cpu[0].hp<game.cpu[0].hp);
 assert.equal(lockSoloHand(null,'rock'),'rock');assert.equal(lockSoloHand('rock','paper'),'rock');
 for(let i=0;i<50&&!game.winner;i++)game=resolveSoloRound(game,'rock','scissors');
 assert.equal(game.winner,'player');assert.equal(game.cpu[0].hp,0);
 assert.throws(()=>resolveSoloRound(game,'rock','scissors'));
});
test('power max 300, rarity and duplicate levels apply identically to actual solo stats',()=>{
 assert.equal(soloCardStats(card('甲')).power,130);
 const max=soloCardStats(card('甲','SSR',100));assert.equal(max.power,300);assert.equal(max.level,100);
 assert.ok(soloCardStats(card('甲','SSR')).power>soloCardStats(card('甲','N',100)).power);
 const game=createSoloBattle(card('甲','SSR',100),card('乙'),{assist:true});
 assert.equal(game.player[0].hp,max.hp);assert.equal(game.player[0].attack,max.attack*2);assert.equal(game.player[0].defense,max.defense*3);
 assert.equal(game.player[0].power,300);
 assert.throws(()=>createSoloBattle(card(SERAPH,'LR'),card('乙')));
});
test('SSR level 1 outclasses N level 100 without removing rock-paper-scissors counterplay',()=>{
 const low=card('同名比較','N',100),rare=card('同名比較','SSR',1);
 const n=soloCardStats(low),ssr=soloCardStats(rare);
 assert.equal(n.level,100);assert.equal(ssr.level,1);
 assert.ok(ssr.hp>n.hp&&ssr.attack>n.attack&&ssr.defense>n.defense);
 assert.ok(ssr.power>n.power&&ssr.power<=300);
 // A fully trained common card can still win through correct hand choices.
 let match=createSoloBattle(low,rare);
 for(let turn=0;turn<100&&!match.winner;turn++)match=resolveSoloRound(match,'rock','scissors');
 assert.equal(match.winner,'player');
 // The rarer card is stronger even before it receives duplicate upgrades.
 const boosted=soloCardStats(card('同名比較','SSR',100));
 assert.ok(boosted.hp>=ssr.hp&&boosted.attack>=ssr.attack&&boosted.defense>=ssr.defense);
 assert.equal(boosted.power,300);
});
test('special affinity changes damage but keeps HP and KO bounded',()=>{
 assert.equal(specialAffinity({profile:'attack'},{profile:'guard'}),'strong');
 assert.equal(specialAffinity({profile:'guard'},{profile:'attack'}),'weak');
 assert.equal(specialAffinity({profile:'balance'},{profile:'attack'}),'strong');
 assert.equal(specialAffinity({profile:'attack'},{profile:'attack'}),'neutral');
 const cards=Array.from({length:150},(_,i)=>card('相性'+i,'SSR',1));
 const attack=cards.find(c=>soloProfile(c).key==='attack');
 const guard=cards.find(c=>soloProfile(c).key==='guard');
 const balance=cards.find(c=>soloProfile(c).key==='balance');
 for(const [target,expected] of [[guard,'strong'],[balance,'weak'],[attack,'neutral']]){
  const game=createSoloBattle(attack,target);
  game.player[0].gauge=100;
  const event=resolveSoloRound(game,'rock','scissors',{special:true}).history.at(-1);
  assert.equal(event.affinity,expected);
  assert.ok(event.damage>0&&event.damage<=Math.floor(game.cpu[0].maxHp*(expected==='strong'?.42:.32)));
 }
 const strong=createSoloBattle(attack,guard),weak=createSoloBattle(attack,balance);
 strong.player[0].gauge=weak.player[0].gauge=100;
 const high=resolveSoloRound(strong,'rock','scissors',{special:true}).history.at(-1);
 const low=resolveSoloRound(weak,'rock','scissors',{special:true}).history.at(-1);
 assert.ok(high.damage>low.damage);
 const tie=resolveSoloRound(strong,'rock','rock',{special:true}).history.at(-1);
 assert.equal(tie.damage,0);
 assert.equal(tie.affinity,'neutral');
});
test('all 400 catalogue names have unique special moves and finite power',()=>{
 const window={},context={window,URL,document:{baseURI:'https://test.invalid/index.html'}};
 for(const name of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js'])runInNewContext(readFileSync('js/'+name,'utf8'),context);
 const cards=[...window.mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards];
 assert.equal(cards.length,400);
 const names=new Set();
 for(const c of cards){const move=soloMove({...c,stats:[6,6,6]},window);assert.ok(move.name.includes(c.name),c.name);names.add(move.name);assert.ok(soloCardStats(c).power<=300)}
 assert.equal(names.size,400);
});
test('archetypes have distinct motion frames and correct facing direction',()=>{
 const s=['stag','rhino','mantis','wing','charge'].map(type=>JSON.stringify(speciesStrikeFrames(1,true,type)));
 assert.equal(new Set(s).size,5);
 assert.match(speciesStrikeFrames(-1,false,'rhino').attacker[1].transform,/-19px/);
});

test('same rarity has stable meaningful role-specific stats and one power budget',()=>{
 const profiles=Array.from({length:100},(_,i)=>card('昆虫'+i,'SSR',100));
 assert.equal(new Set(profiles.map(c=>soloProfile(c).key)).size,3);
 assert.equal(new Set(profiles.map(c=>soloProfile(c).effect.key)).size,4);
 const stats=profiles.map(soloCardStats);
 assert.ok(new Set(stats.map(c=>c.attack+'-'+c.defense+'-'+c.hp)).size>8);
 for(const s of stats){assert.equal(s.power,300);assert.ok(s.hp>0&&s.attack>0&&s.defense>0)}
 const defender=profiles.find(c=>soloProfile(c).key==='guard');
 const attacker=profiles.find(c=>soloProfile(c).key==='attack');
 assert.ok(soloCardStats(defender).defense>soloCardStats(attacker).defense);
 assert.ok(soloCardStats(defender).attack<soloCardStats(attacker).attack);
});
test('all four special effects apply only when a charged winner requests them',()=>{
 const cards=Array.from({length:100},(_,i)=>card('技'+i,'SR',20));
 const foe=card('防御','SR');
 for(const key of ['burst','shield','heal','pierce']){
   const own=cards.find(c=>soloProfile(c).effect.key===key);assert.ok(own,key);
   let game=createSoloBattle(own,foe);game.player[0].gauge=100;game.player[0].hp-=20;
   const baseline=resolveSoloRound(game,'rock','scissors');
   const special=resolveSoloRound(game,'rock','scissors',{special:true});
   const event=special.history.at(-1);assert.equal(event.effect,key);assert.equal(special.player[0].gauge,0);
   if(key==='burst'||key==='pierce')assert.ok(event.damage>=baseline.history.at(-1).damage);
   if(key==='heal'){assert.ok(event.healed>0);assert.ok(special.player[0].hp>game.player[0].hp);assert.ok(special.player[0].hp<=special.player[0].maxHp)}
   if(key==='shield'){assert.ok(special.player[0].shield>0);const hit=resolveSoloRound(special,'scissors','rock');assert.equal(hit.player[0].shield,0);assert.ok(hit.history.at(-1).blocked>0)}
   const tie=resolveSoloRound(game,'rock','rock',{special:true});assert.equal(tie.history.at(-1).effect,null);assert.equal(tie.player[0].hp,game.player[0].hp);
   assert.equal(game.player[0].gauge,100);
 }
});
test('boss uses an existing higher rarity card and capped level, never LR assist',()=>{
 const own=card('自分','SR',90),pool=[card('相手1','N'),card('相手2','SSR'),card(SERAPH,'LR')];
 const boss=chooseSoloOpponent(own,pool,{boss:true,random:()=>0});
 assert.equal(boss.name,'相手2');assert.equal(boss.copies,100);assert.equal(soloCardStats(boss).power,300);
 const game=createSoloBattle(own,boss,{boss:true});assert.equal(game.boss,true);assert.equal(game.cpu.length,1);
});
test('defense matters in solo damage and repeated correct hands can beat higher rarity',()=>{
 const attacker=card('攻','SR'),low=card('守','SR');
 let game=createSoloBattle(attacker,low);
 game.cpu[0].defense=0;
 const high={...game,cpu:[{...game.cpu[0],defense:Math.min(60,game.cpu[0].attack*2)}]};
 const normal=resolveSoloRound(game,'rock','scissors').history.at(-1).damage;
 const defended=resolveSoloRound(high,'rock','scissors').history.at(-1).damage;
 assert.ok(defended<normal);
 for(let i=0;i<30;i++){
  let fight=createSoloBattle(card('低'+i,'N'),card('高'+i,'SSR',100),{boss:true});
  for(let t=0;t<40&&!fight.winner;t++){
   fight=resolveSoloRound(fight,'rock','scissors',{special:true});
   for(const side of [fight.player[0],fight.cpu[0]]){assert.ok(side.hp>=0&&side.hp<=side.maxHp);assert.ok(side.gauge>=0&&side.gauge<=100);}
  }
  assert.equal(fight.winner,'player');
  assert.ok(fight.damageDealt>=fight.cpu[0].maxHp);
 }
});

test('plain-language matchup reflects real normal attacks and optional assist, not a made-up affinity bonus',()=>{
 const cases=[[card('低','N'),card('高','SSR',100)],[card('高','SSR',100),card('低','N')],[card('同じ','SR'),card('同じ','SR')]];
 for(const [own,foe] of cases)for(const assist of [false,true]){
  const before=JSON.stringify([own,foe]);const estimate=soloNormalMatchup(own,foe,{assist});
  const game=createSoloBattle(own,foe,{assist});let a=game,b=game,ownWins=0,foeWins=0;
  do{a=resolveSoloRound(a,'rock','scissors');ownWins++}while(!a.winner);
  do{b=resolveSoloRound(b,'scissors','rock');foeWins++}while(!b.winner);
  assert.equal(estimate.playerHits,ownWins);assert.equal(estimate.enemyHits,foeWins);
  assert.equal(estimate.advantage,ownWins<foeWins?'favorable':ownWins>foeWins?'unfavorable':'even');
  assert.equal(JSON.stringify([own,foe]),before);
 }
 assert.equal(soloNormalMatchup(...cases[0]).advantage,'unfavorable');
 assert.equal(soloNormalMatchup(...cases[1]).advantage,'favorable');
 assert.equal(soloNormalMatchup(...cases[2]).advantage,'even');
});
