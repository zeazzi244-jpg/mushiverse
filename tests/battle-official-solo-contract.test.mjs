import test from 'node:test';
import assert from 'node:assert/strict';
import { createSingleBattle, resolveTurn, BATTLE_MODES } from '../js/battle-modes-engine.mjs';

// Official 1-card battle contract. Keep legacy 3/5-card modes separate.
const card = (id) => ({ id, attack: 20, hp: 60, defense: 0, speed: 0, trait: 0, rarity: 'N' });

test('official solo battle has exactly one active insect per side', () => {
  const state = createSingleBattle(card('player'), card('cpu'));
  assert.equal(state.player.length, 1);
  assert.equal(state.cpu.length, 1);
  assert.equal(state.winner, null);
});

test('solo battle ends on first opponent KO and cannot continue', () => {
  let state = createSingleBattle(card('player'), card('cpu'));
  for (let turn = 0; turn < 20 && !state.winner; turn++) {
    state = resolveTurn(state, 'rock', 'scissors');
    assert.equal(state.player.length, 1);
    assert.equal(state.cpu.length, 1);
  }
  assert.equal(state.winner, 'player');
  assert.equal(state.cpu[0].hp, 0);
  assert.ok(state.player[0].hp > 0);
  assert.throws(() => resolveTurn(state, 'rock', 'scissors'), /already finished/);
});

test('solo loss is symmetric and HP never goes negative', () => {
  let state = createSingleBattle(card('player'), card('cpu'));
  for (let turn = 0; turn < 20 && !state.winner; turn++) {
    state = resolveTurn(state, 'scissors', 'rock');
    assert.ok(state.player[0].hp >= 0);
  }
  assert.equal(state.winner, 'cpu');
  assert.equal(state.player[0].hp, 0);
});

test('solo tie deals no damage and keeps both fighters active', () => {
  const before = createSingleBattle(card('player'), card('cpu'), BATTLE_MODES.STRATEGY);
  const after = resolveTurn(before, 'paper', 'paper');
  assert.equal(after.player[0].hp, before.player[0].hp);
  assert.equal(after.cpu[0].hp, before.cpu[0].hp);
  assert.equal(after.winner, null);
  assert.equal(after.history.at(-1).outcome, 0);
});
