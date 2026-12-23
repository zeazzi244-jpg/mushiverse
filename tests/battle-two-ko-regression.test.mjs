// Historical multi-card engine regression only; the official app uses solo-battle.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,createSingleBattle,resolveTurn,BATTLE_MODES} from '../js/battle-modes-engine.mjs';

const card=(id)=>({id,attack:20,hp:60,defense:0,speed:0,trait:0,rarity:'N'});
const team=(prefix,n)=>Array.from({length:n},(_,i)=>card(prefix+i));
const playerWin=(state)=>resolveTurn(state,'rock','scissors');
const cpuWin=(state)=>resolveTurn(state,'scissors','rock');

test('three-card battle ends when second enemy insect is knocked out, not first',()=>{
  let state=createBattle(team('p',3),team('c',3),BATTLE_MODES.CLASSIC);
  let knockouts=0;
  for(let i=0;i<20&&!state.winner;i++){
    state=playerWin(state);
    if(state.history.at(-1).knockout)knockouts++;
    if(knockouts===1)assert.equal(state.winner,null);
  }
  assert.equal(knockouts,2);
  assert.equal(state.winner,'player');
  assert.equal(state.cpu.filter(c=>c.hp===0).length,2);
  assert.ok(state.cpu[2].hp>0,'third insect must remain untouched');
  assert.throws(()=>playerWin(state),/already finished/);
});

test('three-card player defeat is symmetric at two knockouts',()=>{
  let state=createBattle(team('p',3),team('c',3));
  for(let i=0;i<20&&!state.winner;i++)state=cpuWin(state);
  assert.equal(state.winner,'cpu');
  assert.equal(state.player.filter(c=>c.hp===0).length,2);
  assert.ok(state.player[2].hp>0);
});

test('solo practice still ends after one knockout',()=>{
  let state=createSingleBattle(card('p'),card('c'));
  for(let i=0;i<10&&!state.winner;i++)state=playerWin(state);
  assert.equal(state.winner,'player');
  assert.equal(state.cpu[0].hp,0);
});

test('legacy five-card rules still require five knockouts',()=>{
  let state=createBattle(team('p',5),team('c',5));
  for(let i=0;i<30&&!state.winner;i++){
    state=playerWin(state);
    if(state.cpu.filter(c=>c.hp===0).length<5)assert.equal(state.winner,null);
  }
  assert.equal(state.winner,'player');
  assert.equal(state.cpu.filter(c=>c.hp===0).length,5);
});

test('individual HP never drops below zero and reserves keep their HP until active',()=>{
  let state=createBattle(team('p',3),team('c',3));
  state=playerWin(state);
  assert.ok(state.cpu[0].hp<state.cpu[0].maxHp);
  assert.equal(state.cpu[1].hp,state.cpu[1].maxHp);
  assert.equal(state.cpu[2].hp,state.cpu[2].maxHp);
  for(let i=0;i<20&&!state.winner;i++)state=playerWin(state);
  assert.ok(state.cpu.every(c=>c.hp>=0&&c.hp<=c.maxHp));
});
