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

// V5 uses only the tapped, already-settled card. Roles are decorative,
 // not probability hints; no additional queue or reward path.
const V5_ROLES = Object.freeze({N:'logo',R:'logo',SR:'stag',SSR:'beetle',UR:'logo',LR:'albaseraph'});
const V5_RESERVES = Object.freeze({N:'white',R:'blue',SR:'red',SSR:'gold',UR:'rainbow',LR:'rainbow'});
export function planCurrentCapsule({rarity,isNew=false,name='',edition,timeline}) {
  const [reveal]=buildRevealQueue([{rarity,isNew:isNew===true}]);
  const cue=cueForReveal(reveal);
  return Object.freeze({...cue,rarity,effect:reveal.effect,
    duration:timeline?Math.max(1,timeline.duration-timeline.disclose):Math.min(reveal.revealMs,2050),lightning:reveal.highRarity,
    banner:cue.exclusiveCutIn&&name==='アルバセラフ'?'LR · アルバセラフ'+(Number.isInteger(edition)&&edition>=1&&edition<=3?' · #'+edition+' / 3':''):rarity,isNew:isNew===true,
    role:isNew===true?V5_ROLES[rarity]:'none',reserve:V5_RESERVES[rarity],
    // LR and SSR can theatrically change an already-revealed jewel;
    // the actual rarity and legacy 3s receipt/card gate never change.
    shift:isNew===true&&rarity==='SSR'?'red-gold':isNew===true&&rarity==='SR'?'green-red':'none'});

}
// Exactly one already-tapped settled capsule, never the remaining queue.
// The existing manual receipt opener owns the 3-second card gate.
export function createSettledCinematicPlayer({paint,clear,active=()=>true,reduced=()=>false,schedule=setTimeout,unschedule=clearTimeout}) {
 let timers=new Set(),epoch=0;
 const close=()=>{epoch++;for(const timer of timers)unschedule(timer);timers.clear();try{clear()}catch{}};
 const play=(current)=>{
  close();
  if(!active()||reduced())return false;
  let plan;try{plan=planCurrentCapsule(current)}catch{return false;}
  const mine=epoch;
  function later(ms,fn){
   const timer=schedule(()=>{timers.delete(timer);if(mine!==epoch)return;if(!active()||reduced()){close();return;}try{fn()}catch{close();}},ms);
   timers.add(timer);
  }
  // Existing shell reaches its actual tier at 820ms; no pre-reveal hint.
  const at=current.timeline?.disclose??850;
  later(at,()=>paint(plan));
  later(at+plan.duration,close);
  return true;
 };
 return Object.freeze({play,close});
}
