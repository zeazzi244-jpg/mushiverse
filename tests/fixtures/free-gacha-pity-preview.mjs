/**
 * Isolated free-gacha pity preview. No RNG, auth, network, balance or grants.
 * Inputs are synthetic base tiers. Returned tiers are demo-only, never card IDs.
 */
export const PREVIEW_LIMIT = 30;
export const PREVIEW_SOURCE = 'free-fixture';
const high = tier => tier === 'SR' || tier === 'SSR';
const tiers = new Set(['N','R','SR','SSR']);

export function createPityPreview() {
  let misses = 0;
  const completed = new Map();
  const progress = () => Object.freeze({misses, untilGuarantee: PREVIEW_LIMIT - misses});
  function draw({source, drawId, baseTiers} = {}) {
    if (source !== PREVIEW_SOURCE) throw new TypeError('Only free preview draws are supported');
    if (typeof drawId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(drawId) ||
        !Array.isArray(baseTiers) || ![1,10].includes(baseTiers.length)) {
      throw new TypeError('Expected a preview draw ID and one or ten base tiers');
    }
    const base = Array.from(baseTiers);
    if (base.some(tier => !tiers.has(tier))) throw new TypeError('Preview tiers are N, R, SR and SSR only');
    const prior = completed.get(drawId);
    if (prior) {
      if (base.some((tier,i) => prior.cards[i]?.baseTier !== tier) || prior.cards.length !== base.length) {
        throw new Error('Preview draw ID already used with different input');
      }
      return Object.freeze({...prior, replayed:true});
    }
    let nextMisses = misses;
    const cards = base.map(baseTier => {
      const guaranteed = !high(baseTier) && nextMisses + 1 === PREVIEW_LIMIT;
      const tier = guaranteed ? 'SR' : baseTier;
      nextMisses = high(tier) ? 0 : nextMisses + 1;
      return Object.freeze({baseTier,tier,guaranteed});
    });
    const result = Object.freeze({drawId, cards:Object.freeze(cards), replayed:false,
      misses:nextMisses, untilGuarantee:PREVIEW_LIMIT-nextMisses});
    completed.set(drawId,result);
    misses = nextMisses;
    return result;
  }
  return Object.freeze({progress,draw});
}
