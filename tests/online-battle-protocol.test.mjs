import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePassphrase, outcome, createRound, submitHand, revealRound} from '../js/online-battle-protocol.mjs';
test('friend phrases accept Japanese and arbitrary text, not just digits', () => {
  assert.equal(normalizePassphrase('むしばーす最強'), 'むしばーす最強');
  assert.equal(normalizePassphrase('abc 123!'), 'abc 123!');
  assert.throws(() => normalizePassphrase(''), RangeError);
  assert.throws(() => normalizePassphrase('x'.repeat(65)), RangeError);
  assert.throws(() => normalizePassphrase('a\n'), RangeError);
});
test('rock paper scissors results', () => {
  assert.equal(outcome('rock','scissors'), 1);
  assert.equal(outcome('scissors','paper'), 1);
  assert.equal(outcome('paper','rock'), 1);
  assert.equal(outcome('rock','paper'), -1);
  assert.equal(outcome('rock','rock'), 0);
});
test('no early reveal, duplicate or outsider action', () => {
  const r=createRound({playerIds:['a','b'],now:100});
  assert.equal(submitHand(r,'a','rock',101),false);
  assert.throws(()=>revealRound(r,102),/hidden/);
  assert.throws(()=>submitHand(r,'a','paper',102),/already committed/);
  assert.throws(()=>submitHand(r,'c','paper',102),/participant/);
  assert.equal(submitHand(r,'b','scissors',103),true);
  assert.deepEqual(revealRound(r,103),{hands:{a:'rock',b:'scissors'},winner:1,timedOut:false});
  assert.throws(()=>revealRound(r,104),/resolved/);
});
test('ten second deadline and missing hand', () => {
  const r=createRound({playerIds:['a','b'],now:0});
  assert.throws(()=>submitHand(r,'a','rock',10001),/expired/);
  assert.equal(revealRound(r,10000).timedOut,true);
});
