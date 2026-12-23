// Historical multi-card engine regression only; the official app uses solo-battle.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,resolveTurn,BATTLE_MODES,BALANCE} from '../js/battle-modes-engine.mjs';
import {specialMoveFor} from '../js/battle-special-moves.mjs';
const card=(id,trait=0)=>({id,hp:60,attack:20,defense:0,speed:0,trait,rarity:'N',element:'forest'});
const setup=()=>createBattle([card('カブトムシ'),card('クワガタ'),card('蝶')],[card('CPU甲'),card('CPU乙'),card('CPU丙')],BATTLE_MODES.STRATEGY);

test('special gauge charges, fires only when full, and resets without extra charges',()=>{
  let state=setup();
  for(let i=0;i<10;i++)state=resolveTurn(state,'rock','rock');
  assert.equal(state.player[0].gauge,100);
  const before=state.cpu[0].hp;
  state=resolveTurn(state,'rock','scissors',{playerSkill:true});
  const event=state.history.at(-1);
  assert.equal(event.skillUsed,true);
  assert.equal(event.kind,'special');
  assert.equal(state.player[0].gauge,0);
  assert.ok(state.cpu[0].hp<before);
  assert.ok(event.damage<=Math.floor(state.cpu[0].maxHp*BALANCE.maxDamageRatio));
  assert.equal(specialMoveFor(state.player[0]).choreography,'rhino');
});
test('special cannot activate before gauge is ready',()=>{
  const state=resolveTurn(setup(),'rock','scissors',{playerSkill:true});
  assert.equal(state.history[0].skillUsed,false);
  assert.equal(state.player[0].gauge,20);
});
test('CPU specials use the same 100 percent gauge rule',()=>{
  let state=setup();
  for(let i=0;i<10;i++)state=resolveTurn(state,'paper','paper');
  assert.equal(state.cpu[0].gauge,100);
  state=resolveTurn(state,'scissors','rock',{cpuSkill:true});
  assert.equal(state.history.at(-1).skillUsed,true);
  assert.equal(state.cpu[0].gauge,0);
});
test('specials do not affect untouched reserve HP',()=>{
  let state=setup();
  for(let i=0;i<10;i++)state=resolveTurn(state,'rock','rock');
  state=resolveTurn(state,'rock','scissors',{playerSkill:true});
  assert.equal(state.cpu[1].hp,state.cpu[1].maxHp);
  assert.equal(state.cpu[2].hp,state.cpu[2].maxHp);
});
