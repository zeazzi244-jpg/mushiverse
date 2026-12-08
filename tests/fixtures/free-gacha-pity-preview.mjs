/**
 * Isolated free-gacha pity preview. No RNG, auth, network, balance or grants.
 * Inputs are synthetic base tiers. Returned tiers are demo-only, never card IDs.
 */
export const SR_PREVIEW_LIMIT = 30;
export const SSR_PREVIEW_LIMIT = 100;
export const PREVIEW_SOURCE = 'free-fixture';
const isSsr = tier => tier === 'SSR';
const isSrOrBetter = tier => tier === 'SR' || isSsr(tier);
const tiers = new Set(['N','R','SR','SSR']);

export function createPityPreview() {
  let srMisses = 0, ssrMisses = 0;
  const completed = new Map();
  const snapshot = (sr,ssr) => Object.freeze({
    srMisses:sr, ssrMisses:ssr, untilSr:SR_PREVIEW_LIMIT-sr, untilSsr:SSR_PREVIEW_LIMIT-ssr
  });
  const progress = () => snapshot(srMisses,ssrMisses);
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
    let sr = srMisses, ssr = ssrMisses;
    const cards = base.map(baseTier => {
      const ceiling = !isSsr(baseTier) && ssr + 1 === SSR_PREVIEW_LIMIT ? 'SSR' :
        !isSrOrBetter(baseTier) && sr + 1 === SR_PREVIEW_LIMIT ? 'SR' : null;
      const tier = ceiling ?? baseTier;
      sr = isSrOrBetter(tier) ? 0 : sr + 1;
      ssr = isSsr(tier) ? 0 : ssr + 1;
      return Object.freeze({baseTier,tier,ceiling});
    });
    const result = Object.freeze({drawId, cards:Object.freeze(cards), replayed:false,
      progress:snapshot(sr,ssr)});
    completed.set(drawId,result);
    srMisses = sr;
    ssrMisses = ssr;
    return result;
  }
  return Object.freeze({progress,draw});
}
