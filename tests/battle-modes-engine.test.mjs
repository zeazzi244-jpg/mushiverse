import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_MODES, BALANCE, balancedStats, compareHands, createBattle, resolveTurn } from '../js/battle-modes-engine.mjs';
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
test('ties build gauges without damage',()=>{
 const initial=createBattle(team(),team());
 const s=resolveTurn(initial,'paper','paper');
 assert.equal(s.player[0].hp,initial.player[0].hp);assert.equal(s.cpu[0].hp,initial.cpu[0].hp);
 assert.equal(s.player[0].gauge,10);assert.equal(s.cpu[0].gauge,10);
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
