import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_MODES, BALANCE, balancedStats, elementMultiplier, compareHands, createBattle, resolveTurn, damageTotals } from '../js/battle-modes-engine.mjs';
const team = () => Array.from({length:5}, (_,i)=>({id:i,hp:70,attack:16}));
test('all nine rock paper scissors outcomes',()=>{
 const hands=['rock','scissors','paper'];
 const expected=[[0,1,-1],[-1,0,1],[1,-1,0]];
 hands.forEach((a,i)=>hands.forEach((b,j)=>assert.equal(compareHands(a,b),expected[i][j])));
});
test('single knockout advances to next card rather than ending battle',()=>{
 let s=createBattle(team(),team());
 for(let i=0;i<5;i++)s=resolveTurn(s,'rock','scissors');
 assert.equal(s.cpu[0].hp,0);assert.equal(s.winner,null);
 assert.ok(s.cpu[1].hp>0);
});
test('five knockouts finish the battle',()=>{
 let s=createBattle(team(),team());
 for(let i=0;i<25;i++)s=resolveTurn(s,'rock','scissors');
 assert.equal(s.winner,'player');assert.throws(()=>resolveTurn(s,'rock','scissors'));
});
test('legacy three-card matches end after two knockouts on either side',()=>{
  const trio=team().slice(0,3);
  for(const loser of ['cpu','player']){
    let game=createBattle(trio,trio,'strategy');
    for(let index=0;index<3;index++){
      game[loser][index].hp=2;
      game=resolveTurn(game,loser==='cpu'?'rock':'scissors',loser==='cpu'?'scissors':'rock');
      assert.equal(game.history.at(-1).damage,2);
      assert.equal(game[loser].filter(c=>c.hp>0).length,2-index);
      assert.equal(game.winner,index===0?null:loser==='cpu'?'player':'cpu');
      if(game.winner)break;
    }
  }
  assert.throws(()=>createBattle(trio,team()));
  assert.throws(()=>createBattle(team(),trio));
});
test('ties build gauges without damage',()=>{
 const initial=createBattle(team(),team());
 const s=resolveTurn(initial,'paper','paper');
 assert.equal(s.player[0].hp,initial.player[0].hp);assert.equal(s.cpu[0].hp,initial.cpu[0].hp);
 assert.equal(s.player[0].gauge,10);assert.equal(s.cpu[0].gauge,10);
});

test('A knockout reports only HP actually lost, on the outgoing card, for either side',()=>{
 for(const side of ['player','cpu']){
   const initial=createBattle(team(),team(),'strategy');
   initial[side][0].hp=2;
   const before=damageTotals(initial);
   const next=resolveTurn(initial,side==='cpu'?'paper':'rock',side==='cpu'?'rock':'paper');
   const event=next.history.at(-1), after=damageTotals(next);
   assert.equal(event.damage,2);assert.equal(event.before-event.after,event.damage);
   assert.ok(event.knockout);assert.equal(event.cpuIndex,0);assert.equal(event.playerIndex,0);
   assert.equal(next[side][1].hp,initial[side][1].hp);
   assert.equal(after.dealt+after.taken-before.dealt-before.taken,2);
 }
});
test('Speed, defense and the special meter affect distinct attacks only in strategy mode',()=>{
 const cards=team().map(c=>({...c,speed:10})),foes=team().map(c=>({...c,defense:20,speed:4}));
 const battle=createBattle(cards,foes,'strategy');
 assert.equal(resolveTurn(battle,'scissors','paper').history[0].kind,'critical');
 assert.equal(resolveTurn(battle,'rock','scissors').history[0].kind,'guard');
 battle.player[0].gauge=100;
 const special=resolveTurn(battle,'rock','scissors',{playerSkill:true});
 assert.equal(special.history[0].kind,'special');
 assert.equal(resolveTurn(special,'rock','scissors',{playerSkill:true}).history[1].kind,'guard');
});
test('strategy multiplier does not affect classic mode',()=>{
 const classic=resolveTurn(createBattle(team(),team(),BATTLE_MODES.CLASSIC),'rock','scissors',{elementMultiplier:1.5});
 const strategy=resolveTurn(createBattle(team(),team(),BATTLE_MODES.STRATEGY),'rock','scissors',{elementMultiplier:1.5});
 assert.equal(classic.history[0].damage,16);assert.equal(strategy.history[0].damage,18);
});
test('rarity has no effect on stats, budgets and damage are bounded',()=>{
 const n=balancedStats({hp:60,attack:100,rarity:'N'});
 const lr=balancedStats({hp:9999,attack:100,rarity:'LR'});
 assert.deepEqual(n,lr);
 assert.equal(n.attack*3+n.hp,BALANCE.statBudget);
 const s=resolveTurn(createBattle(team(),team(),BATTLE_MODES.STRATEGY),'rock','scissors',{elementMultiplier:999});
 assert.ok(s.history[0].damage<=Math.floor(s.cpu[0].maxHp*BALANCE.maxDamageRatio));
});
test('invalid input is rejected and nonfinite multiplier cannot corrupt HP',()=>{
 assert.throws(()=>createBattle(team().slice(1),team()));
 assert.throws(()=>compareHands('invalid','rock'));
 const s=resolveTurn(createBattle(team(),team(),BATTLE_MODES.STRATEGY),'rock','scissors',{elementMultiplier:NaN});
 assert.ok(Number.isFinite(s.cpu[0].hp));
});

test('special attack requires full gauge and only works in strategy mode',()=>{
 let s=createBattle(team(),team(),BATTLE_MODES.STRATEGY);
 const before=resolveTurn(s,'rock','scissors',{playerSkill:true});
 assert.equal(before.history[0].skillUsed,false);
 for(let i=0;i<10;i++)s=resolveTurn(s,'rock','rock');
 assert.equal(s.player[0].gauge,100);
 const charged=resolveTurn(s,'rock','scissors',{playerSkill:true});
 assert.equal(charged.history.at(-1).skillUsed,true);
 assert.equal(charged.player[0].gauge,0);
 assert.ok(charged.history.at(-1).damage<=Math.floor(charged.cpu[0].maxHp*BALANCE.maxDamageRatio));
 const classic=createBattle(team(),team(),BATTLE_MODES.CLASSIC);
 for(let i=0;i<10;i++)classic.player[0].gauge=100;
 const noSpecial=resolveTurn(classic,'rock','scissors',{playerSkill:true});
 assert.equal(noSpecial.history.at(-1).skillUsed,false);
});
test('a special never activates on a losing hand',()=>{
 const s=createBattle(team(),team(),BATTLE_MODES.STRATEGY);
 s.player[0].gauge=100;
 const result=resolveTurn(s,'scissors','rock',{playerSkill:true});
 assert.equal(result.history.at(-1).skillUsed,false);
 assert.equal(result.player[0].gauge,100);
});

test('elemental triangle is reciprocal and equal for both players',()=>{
 const cycle=[['forest','storm'],['storm','flame'],['flame','forest']];
 for(const [a,b] of cycle){
   assert.equal(elementMultiplier(a,b),1.15);
   assert.equal(elementMultiplier(b,a),0.85);
 }
 assert.equal(elementMultiplier('forest','forest'),1);
 assert.equal(elementMultiplier(null,'forest'),1);
 const a=team().map((c,i)=>({...c,element:i?'storm':'forest'}));
 const b=team().map((c,i)=>({...c,element:i?'forest':'storm'}));
 const player=resolveTurn(createBattle(a,b,BATTLE_MODES.STRATEGY),'rock','scissors');
 const cpu=resolveTurn(createBattle(b,a,BATTLE_MODES.STRATEGY),'scissors','rock');
 assert.equal(player.history[0].damage,cpu.history[0].damage);
 assert.equal(player.history[0].damage,18);
});
