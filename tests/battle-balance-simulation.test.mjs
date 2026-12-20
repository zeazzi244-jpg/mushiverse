import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_MODES, createBattle, resolveTurn, BALANCE } from '../js/battle-modes-engine.mjs';
import {startTeamBattle,playBattleTurn} from '../js/battle-modes-adapter.mjs';
const hands=['rock','scissors','paper'];
const team=(rarity)=>Array.from({length:5},(_,i)=>({id:rarity+i,rarity,hp:50+i*10,attack:8+i*4}));
function run(seed, mode, reverse=false){
 let x=seed>>>0;
 const rand=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};
 let battle=createBattle(team(reverse?'LR':'N'),team(reverse?'N':'LR'),mode);
 let maxDamage=0;
 for(let i=0;i<500&&!battle.winner;i++){
   const a=hands[Math.floor(rand()*3)],b=hands[Math.floor(rand()*3)];
   const before=battle;
   battle=resolveTurn(battle,a,b,{elementMultiplier:mode===BATTLE_MODES.STRATEGY?(i%2?0.85:1.15):1,playerSkill:true,cpuSkill:true});
   const damage=battle.history.at(-1).damage;
   const defender=a===b?null:(battle.history.at(-1).outcome===1?before.cpu:before.player).find(c=>c.hp>0);
   if(defender)assert.ok(damage<=Math.floor(defender.maxHp*BALANCE.maxDamageRatio));
   maxDamage=Math.max(maxDamage,damage);
 }
 return battle;
}
test('200 seeded matches terminate and do not favor a rarity label',()=>{
 for(const mode of Object.values(BATTLE_MODES)){
   let playerWins=0,cpuWins=0;
   for(let i=1;i<=200;i++){
     const result=run(i*7919,mode,i%2===0);
     assert.ok(result.winner==='player'||result.winner==='cpu','match must finish');
     assert.ok(result.turn<=500);
     playerWins+=Number(result.winner==='player');
     cpuWins+=Number(result.winner==='cpu');
   }
   // Broad sanity range, not a statistical guarantee.
   assert.ok(playerWins>40 && cpuWins>40,mode+' suspicious imbalance');
 }
});

for(const size of [3,5])test('2,000 CPU matches at '+size+' vs '+size+' conserve damage and allow low-rarity wins',t=>{
 for(const difficulty of [0,1,2,3]){
  let wins=0,turns=0;
  for(let seed=1;seed<=500;seed++){
   let x=seed*7919;
   const rand=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
   const cards=[[8,6,4],[3,9,6],[6,4,8],[4,6,8],[9,6,3]].slice(0,size).map((stats,i)=>({name:'N'+i,rarity:'N',stats}));
   const rivals=cards.map((c,i)=>({...c,name:i?'SSR'+i:'創世の白蝶・アルバセラフ',rarity:i?'SSR':'LR'}));
   let game=startTeamBattle(cards,rivals,'strategy'),damage=0;
   while(!game.winner&&game.turn<500){
    game=playBattleTurn(game,hands[Math.floor(rand()*3)],rand,{difficulty,playerSkill:true});
    const last=game.history.at(-1);
    assert.equal(last.damage,last.before-last.after);
    damage+=last.damage;
   }
   assert.ok(game.winner);
   assert.equal(game.player.concat(game.cpu).reduce((sum,c)=>sum+c.maxHp-c.hp,0),damage);
   turns+=game.turn;wins+=Number(game.winner==='player');
  }
  assert.ok(wins>175&&wins<325,'unexpectedly one-sided: '+wins);
  t.diagnostic('CPU '+difficulty+' · low-rarity wins '+wins+'/500 · mean turns '+(turns/500).toFixed(1));
 }
});
