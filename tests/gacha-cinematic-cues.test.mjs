import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRevealQueue, createRevealPlayer, cueForReveal } from '../js/gacha-cinematic-cues.mjs';

test('only 1 or 10 already-confirmed results are accepted', () => {
  assert.throws(() => buildRevealQueue([]), TypeError);
  assert.throws(() => buildRevealQueue(Array(2).fill({ rarity:'N' })), TypeError);
  assert.equal(buildRevealQueue([{rarity:'N'}]).length, 1);
});
test('ten reveals remain ordered and skipping does not duplicate them', () => {
  const results = Array.from({length:10}, (_,i) => ({rarity:i===9?'LR':'N',isNew:i===9}));
  const player = createRevealPlayer(results);
  assert.equal(player.next().index, 0);
  assert.deepEqual(player.skip().map(x=>x.index), [1,2,3,4,5,6,7,8,9]);
  assert.equal(player.next(), null);
  assert.deepEqual(player.skip(), []);
});
test('rarity effects do not mutate confirmed results', () => {
  const result = Object.freeze({rarity:'SSR',isNew:true,cardId:'card-1'});
  const queue = buildRevealQueue([result]);
  assert.equal(queue[0].effect,'gold');
  assert.equal(cueForReveal(queue[0]).blackout,true);
  assert.equal(result.cardId,'card-1');
});
test('LR has a dedicated cue', () => {
  const [reveal] = buildRevealQueue([{rarity:'LR'}]);
  assert.equal(cueForReveal(reveal).exclusiveCutIn,true);
});
