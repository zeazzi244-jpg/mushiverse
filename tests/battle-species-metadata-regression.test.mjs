import test from 'node:test';
import assert from 'node:assert/strict';
import {toBattleCards,startTeamBattle} from '../js/battle-modes-adapter.mjs';
import {BATTLE_MODES,resolveTurn} from '../js/battle-modes-engine.mjs';
import {specialMoveFor} from '../js/battle-special-moves.mjs';
const card=(name,species)=>({name,rarity:'N',stats:[10,10,10],species});
test('species metadata survives adapter, battle initialization and turns',()=>{
 const deck=[card('架空甲','stag-beetle'),card('架空乙','rhinoceros-beetle'),card('架空丙','dragonfly')];
 const adapted=toBattleCards(deck);
 assert.deepEqual(adapted.map(c=>c.species),deck.map(c=>c.species));
 let state=startTeamBattle(deck,deck,BATTLE_MODES.STRATEGY);
 assert.deepEqual(state.player.map(c=>c.species),deck.map(c=>c.species));
 state=resolveTurn(state,'rock','rock');
 assert.deepEqual(state.player.map(c=>c.species),deck.map(c=>c.species));
 assert.equal(specialMoveFor(state.player[0]).choreography,'stag');
 assert.equal(specialMoveFor(state.player[1]).choreography,'rhino');
 assert.equal(specialMoveFor(state.player[2]).choreography,'wing');
});
test('missing species is safe and leaves battle balance unchanged',()=>{
 const deck=[card('オリジナル甲'),card('オリジナル乙'),card('オリジナル丙')];
 const state=startTeamBattle(deck,deck,BATTLE_MODES.STRATEGY);
 assert.equal(state.player[0].species,'');
 assert.equal(specialMoveFor(state.player[0]).choreography,'charge');
 assert.equal(state.player[0].hp,state.cpu[0].hp);
 assert.equal(state.player[0].attack,state.cpu[0].attack);
});
