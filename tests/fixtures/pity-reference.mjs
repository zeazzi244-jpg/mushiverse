// Reference model for the proposed pity policy. This is intentionally NOT
// imported by the client, the edge function, or production SQL.
// A real implementation must perform counter/receipt/cards in one locked DB
// transaction, and only after a natural LR outcome is stock-verified.
const rank=Object.freeze({N:0,R:1,SR:2,SSR:3,LR:4});
function validCounter(value,max){
  return Number.isSafeInteger(value)&&value>=0&&value<max;
}
export function previewGuarantees(previous,natural){
  if(!previous||!validCounter(previous.srMisses,30)||!validCounter(previous.ssrMisses,100))
    throw new Error('invalid pity state');
  if(!Array.isArray(natural)||![1,10].includes(natural.length)||
      natural.some(tier=>!Object.hasOwn(rank,tier)))
    throw new Error('invalid draw batch');
  // Proposal: SR+ and SSR+ thresholds measure successive eligible,
  // committed draws without that tier or higher. LR is never downgraded
  // or synthesized by the guarantee.
  let {srMisses,ssrMisses}=previous;
  const results=[];
  for(const rolled of natural){
    const floor=ssrMisses===99?'SSR':srMisses===29?'SR':'N';
    const rarity=rank[rolled]>=rank[floor]?rolled:floor;
    results.push({rolled,rarity,guaranteed:rarity!==rolled});
    srMisses=rank[rarity]>=rank.SR?0:srMisses+1;
    ssrMisses=rank[rarity]>=rank.SSR?0:ssrMisses+1;
  }
  return {results,next:{srMisses,ssrMisses}};
}
export function remaining(previous){
  if(!previous||!validCounter(previous.srMisses,30)||!validCounter(previous.ssrMisses,100))
    return null;
  return {sr:30-previous.srMisses,ssr:100-previous.ssrMisses};
}
