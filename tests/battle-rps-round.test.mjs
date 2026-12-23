import test from 'node:test';
import assert from 'node:assert/strict';
import { CHOICE_WINDOW_MS, createRound, submitHand, resolveRound, remainingMs } from '../js/battle-rps-round.mjs';
test('both sides have the same twenty-second deadline', () => {
 const r=createRound(1000); assert.equal(CHOICE_WINDOW_MS,20000); assert.equal(r.deadline,21000); assert.equal(remainingMs(r,6000),15000);
});
test('locks hands independently and hides resolution until both lock', () => {
 let r=createRound(0); r=submitHand(r,'player','rock',100).round;
 assert.equal(resolveRound(r,200).status,'waiting');
 assert.equal(submitHand(r,'player','paper',300).accepted,false);
 r=submitHand(r,'opponent','scissors',500).round;
 assert.equal(resolveRound(r,500).winner,'player');
});
test('timeout does not silently choose a hand', () => {
 const r=createRound(0); assert.equal(submitHand(r,'player','rock',20000).accepted,false);
 assert.equal(resolveRound(r,20000).status,'timeout');
});
test('draw and opponent win', () => {
 let r=createRound(0); r=submitHand(r,'player','paper',1).round; r=submitHand(r,'opponent','paper',2).round;
 assert.equal(resolveRound(r,2).winner,'draw');
 r=createRound(0);r=submitHand(r,'player','scissors',1).round;r=submitHand(r,'opponent','rock',2).round;
 assert.equal(resolveRound(r,2).winner,'opponent');
});
