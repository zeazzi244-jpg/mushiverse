(() => {
  'use strict';
  async function publicCounts(db,profile){
    const response=await db.rpc('public_follow_counts_v1',{profile});
    if(!response.error){
      const row=response.data?.[0];
      return response.data?.length===1 && [row?.followers,row?.following].every(n=>Number.isSafeInteger(n)&&n>=0)
        ? row : null;
    }
    // During the additive rollout only a missing RPC may use the old count endpoint.
    if(response.error.code!=='PGRST202')return null;
    const counts=await Promise.all(['followed_id','follower_id'].map(column=>
      db.from('user_follows').select(column,{count:'exact',head:true}).eq(column,profile)));
    if(counts.some(item=>item.error || !Number.isSafeInteger(item.count) || item.count<0))return null;
    return {followers:counts[0].count,following:counts[1].count};
  }
  window.mushiversePublicFollowCounts=publicCounts;
})();
