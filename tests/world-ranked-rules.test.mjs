import test from 'node:test';
import assert from 'node:assert/strict';
import {RANKED_START_RATING,rankedTier,rankedExpected,rankedRatingChange,worldLeaderboard} from '../js/world-ranked-rules.mjs';
test('world ranked tiers progress monotonically',()=>{
 assert.equal(RANKED_START_RATING,1000);
 assert.equal(rankedTier(1000),'Bronze');
 assert.equal(rankedTier(1100),'Silver');
 assert.equal(rankedTier(1250),'Gold');
 assert.equal(rankedTier(1450),'Platinum');
 assert.equal(rankedTier(1700),'Master');
 assert.equal(rankedTier(2000),'Legend');
});
test('stronger opponent rewards more rating on win',()=>{
 assert.ok(rankedRatingChange(1000,1400,1).delta>rankedRatingChange(1000,600,1).delta);
 assert.ok(rankedRatingChange(1000,600,0).delta<rankedRatingChange(1000,1400,0).delta);
 assert.equal(rankedExpected(1000,1000),.5);
 assert.equal(rankedRatingChange(1000,1000,.5).delta,0);
 assert.throws(()=>rankedRatingChange(1000,1000,2),RangeError);
});
test('world leaderboard is deterministic and deduplicated',()=>{
 const data=[{playerId:'b',displayName:'B',rating:1200,wins:2},{playerId:'a',displayName:'A',rating:1200,wins:3},{playerId:'b',displayName:'B',rating:1100,wins:1},{playerId:'c',displayName:'C',rating:2100,wins:10}];
 assert.deepEqual(worldLeaderboard(data).map(x=>x.playerId),['c','a','b']);
 assert.deepEqual(worldLeaderboard(data).map(x=>x.rank),[1,2,3]);
 assert.equal(worldLeaderboard(data,1)[0].tier,'Legend');
 assert.throws(()=>worldLeaderboard(data,101),TypeError);
});
