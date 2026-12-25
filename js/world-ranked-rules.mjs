// World solo ranked season rules. Pure, deterministic, server-authoritative inputs only.
// This module NEVER writes currency, inventory, purchases, or user profiles.
// A production service must authenticate players and validate match results before calling it.
export const RANKED_SEASON='solo-world-s1';
export const RANKED_START_RATING=1000;
export const RANKED_TIERS=Object.freeze([
 {name:'Bronze',min:0},{name:'Silver',min:1100},{name:'Gold',min:1250},
 {name:'Platinum',min:1450},{name:'Master',min:1700},{name:'Legend',min:2000}
]);
export function rankedTier(rating){
 const score=Number.isFinite(rating)?Math.max(0,rating):RANKED_START_RATING;
 return [...RANKED_TIERS].reverse().find(t=>score>=t.min).name;
}
export function rankedExpected(a,b){
 if(!Number.isFinite(a)||!Number.isFinite(b))throw new TypeError('Invalid rating');
 return 1/(1+10**((b-a)/400));
}
export function rankedRatingChange(own,opponent,result,{k=24}={}){
 if(![0,.5,1].includes(result)||!Number.isFinite(k)||k<0||k>32)throw new RangeError('Invalid ranked result');
 const delta=Math.round(k*(result-rankedExpected(own,opponent)));
 return {before:own,after:Math.max(0,own+delta),delta};
}
// Display-only ranking; data must come from authenticated, server-validated matches.
// IDs are stable tie breakers, never trust user-provided win totals for real rewards.
export function worldLeaderboard(entries,limit=100){
 if(!Array.isArray(entries)||!Number.isInteger(limit)||limit<1||limit>100)throw new TypeError('Invalid leaderboard');
 const unique=new Map();
 for(const e of entries){
  if(typeof e?.playerId!=='string'||!e.playerId||!Number.isFinite(e.rating)||e.rating<0)continue;
  const row={playerId:e.playerId,displayName:String(e.displayName||'Player').slice(0,32),rating:Math.floor(e.rating),wins:Math.max(0,Math.floor(Number(e.wins)||0))};
  if(!unique.has(row.playerId)||unique.get(row.playerId).rating<row.rating)unique.set(row.playerId,row);
 }
 return [...unique.values()].sort((a,b)=>b.rating-a.rating||b.wins-a.wins||a.playerId.localeCompare(b.playerId)).slice(0,limit).map((e,i)=>({...e,rank:i+1,tier:rankedTier(e.rating)}));
}
