import test from 'node:test';
import assert from 'node:assert/strict';
import { toBattleCards, startFiveCardBattle, startSingleCardBattle, chooseCpuHand, playFiveCardTurn } from '../js/battle-modes-adapter.mjs';
const team=()=>Array.from({length:5},(_,i)=>({name:'虫'+i,rarity:i?'N':'LR',stats:[6,6,6]}));
test('legacy five-card deck maps without rarity bonus',()=>{
 const cards=toBattleCards(team());assert.equal(cards.length,5);
 assert.equal(cards[0].attack,cards[1].attack);
 assert.equal(cards[0].hp,cards[1].hp);
});
test('new battle starts from existing card model',()=>{
 const state=startFiveCardBattle(team(),team(),'classic');
 assert.equal(state.player.length,5);
 assert.equal(state.winner,null);
});
test('CPU does not read player current hand',()=>{
 const state=startFiveCardBattle(team(),team(),'classic');
 assert.equal(chooseCpuHand(state,()=>0),'rock');
 const next=playFiveCardTurn(state,'paper',()=>0);
 assert.equal(next.history[0].cpuHand,'rock');
 assert.equal(next.history[0].outcome,1);
});
test('bad legacy deck fails safely',()=>assert.throws(()=>toBattleCards(team().slice(1))));
test('one-card practice applies bounded duplicate upgrades without boosting loans or LR',()=>{
 const card=team()[1], cpu=team()[2];
 const base=startSingleCardBattle(card,cpu);
 const boosted=startSingleCardBattle({...card,duplicateLevel:3},cpu);
 assert.equal(boosted.player.length,1);
 assert.equal(boosted.cpu.length,1);
 assert.equal(boosted.player[0].attack,base.player[0].attack+3);
 assert.equal(boosted.player[0].hp,base.player[0].hp+2);
 assert.deepEqual(base.cpu,boosted.cpu);
 assert.equal(playFiveCardTurn(boosted,'paper',()=>0).history[0].damage,base.player[0].attack+3);
 for(const flags of [{loan:true},{rarity:'LR'}]){
  const result=startSingleCardBattle({...card,...flags,duplicateLevel:4},cpu).player[0];
  assert.deepEqual(result,{...base.player[0],rarity:flags.rarity??card.rarity});
 }
 assert.equal(startSingleCardBattle({...card,duplicateLevel:100},cpu).player[0].attack,base.player[0].attack+4);
});
