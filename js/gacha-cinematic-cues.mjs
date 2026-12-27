// MUSHIVERSE: presentation-only gacha cue planner.
// Never performs draws, spends currency, or grants cards.
export const RARITIES = Object.freeze(['N','R','SR','SSR','UR','LR']);
const LEVEL = Object.freeze({ N:0, R:1, SR:2, SSR:3, UR:4, LR:5 });
const EFFECT = Object.freeze({
  N:'normal', R:'blue', SR:'purple', SSR:'gold', UR:'rainbow', LR:'legendary'
});

export function buildRevealQueue(confirmedResults) {
  if (!Array.isArray(confirmedResults) || ![1,10].includes(confirmedResults.length)) {
    throw new TypeError('Expected exactly 1 or 10 confirmed draw results');
  }
  return confirmedResults.map((result, index) => {
    if (!result || typeof result !== 'object' || !Object.hasOwn(LEVEL, result.rarity)) {
      throw new TypeError('Invalid confirmed rarity at index ' + index);
    }
    return Object.freeze({
      index,
      rarity: result.rarity,
      effect: EFFECT[result.rarity],
      highRarity: LEVEL[result.rarity] >= LEVEL.SSR,
      // Cosmetic only. This does not modify the confirmed result.
      revealMs: result.isNew ? 2200 : 900,
    });
  });
}

export function createRevealPlayer(confirmedResults) {
  const queue = Object.freeze(buildRevealQueue(confirmedResults));
  let cursor = 0;
  return Object.freeze({
    get length() { return queue.length; },
    get remaining() { return queue.length - cursor; },
    next() { return cursor < queue.length ? queue[cursor++] : null; },
    skip() { const rest = queue.slice(cursor); cursor = queue.length; return rest; },
  });
}

export function cueForReveal(reveal) {
  if (!reveal || !Object.hasOwn(LEVEL, reveal.rarity)) throw new TypeError('Invalid reveal');
  const high = LEVEL[reveal.rarity] >= LEVEL.SSR;
  return Object.freeze({
    flash: reveal.effect,
    blackout: high,
    heavyBass: high,
    lightning: LEVEL[reveal.rarity] >= LEVEL.UR,
    exclusiveCutIn: reveal.rarity === 'LR',
    reducedMotionSafe: true,
  });
}
