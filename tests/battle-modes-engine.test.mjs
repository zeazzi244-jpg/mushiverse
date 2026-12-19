import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_MODES, compareHands, createBattle, resolveTurn } from '../js/battle-modes-engine.mjs';
const team = () => Array.from({length:5}, (_,i)=>({id:i,hp:10,attack:10}));
test('all nine rock paper scissors outcomes',()=>{
 const hands=['rock','scissors','paper'];
 const expected=[[0,1,-1],[-1,0,1],[1,-1,0]];
 hands.forEach((a,i)=>hands.forEach((b,j)=>assert.equal(compareHands(a,b),expected[i][j])));
});
test('single defeat advances to next card instead of ending battle',()=>{
 const next=resolveTurn(createBattle(team(),team()),'rock','scissors');
 assert.equal(next.cpu[0].hp,0);assert.equal(next.winner,null);
 assert.equal(resolveTurn(next,'rock','scissors').cpu[1].hp,0);
});
test('five defeats finish the battle',()=>{
 let s=createBattle(team(),team());for(let i=0;i<5;i++)s=resolveTurn(s,'rock','scissors');
 assert.equal(s.winner,'player');assert.throws(()=>resolveTurn(s,'rock','scissors'));
});
test('ties build gauges without damage',()=>{
 const s=resolveTurn(createBattle(team(),team()),'paper','paper');
 assert.equal(s.player[0].hp,10);assert.equal(s.cpu[0].hp,10);
 assert.equal(s.player[0].gauge,10);assert.equal(s.cpu[0].gauge,10);
});
test('strategy multiplier does not affect classic mode',()=>{
 const classic=resolveTurn(createBattle(team(),team(),BATTLE_MODES.CLASSIC),'rock','scissors',{elementMultiplier:1.5});
 const strategy=resolveTurn(createBattle(team(),team(),BATTLE_MODES.STRATEGY),'rock','scissors',{elementMultiplier:1.5});
 assert.equal(classic.history[0].damage,10);assert.equal(strategy.history[0].damage,15);
});
test('input validation',()=>{
 assert.throws(()=>createBattle(team().slice(1),team()));
 assert.throws(()=>compareHands('invalid','rock'));
});
