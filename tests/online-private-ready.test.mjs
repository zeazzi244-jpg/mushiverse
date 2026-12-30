import test from 'node:test';
import assert from 'node:assert/strict';
import {privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002', id='00000000-0000-4000-8000-000000000003';
const m={id,a,b,status:'ready',attempt_no:1,turn:0,revision:1,a_card:{card_id:1,rarity:'N',copies:1},b_card:{card_id:2,rarity:'N',copies:1}};
const response=(check,now='2026-12-30T01:00:00Z')=>({ok:true,server_now:now,match:m,ready_check:check});
const options={readyHandshake:true},input={action:'status',match:id};
test('pilot ready preview shows both cards without creating game or round',async()=>{
 const calls=[];const r=await privateDuel(async x=>{calls.push(x.p_action);return response({a_ready:false,b_ready:false,starts_at:null})},a,input,options);
 assert.deepEqual(calls,['status']);assert.equal(r.match.phase,'ready');assert.ok(r.match.own.hp>0&&r.match.opponent.hp>0);assert.equal(r.match.deadline,null);assert.deepEqual(r.match.readyCheck,{selfReady:false,opponentReady:false,startsAt:null});
});
test('one ready or incomplete countdown cannot initialize',async()=>{
 for(const check of [{a_ready:true,b_ready:false,starts_at:null},{a_ready:true,b_ready:true,starts_at:'2026-12-30T01:00:03Z'}]){
 const calls=[];const r=await privateDuel(async x=>{calls.push(x.p_action);return response(check)},b,{action:'ready',match:id},options);
 assert.deepEqual(calls,['ready']);assert.equal(r.match.phase,'ready');assert.equal(r.match.readyCheck.opponentReady,true);assert.equal(r.match.deadline,null);
 }
});
test('both acknowledged and server deadline reached initializes with original engine',async()=>{
 const calls=[];const r=await privateDuel(async x=>{calls.push(x.p_action);if(x.p_action==='initialize'){assert.equal(x.p_game.turn,0);return {ok:true,server_now:'2026-12-30T01:00:04Z',match:{...m,status:'playing',game:x.p_game,round_deadline:'2026-12-30T01:00:14Z'}};}return response({a_ready:true,b_ready:true,starts_at:'2026-12-30T01:00:03Z'},'2026-12-30T01:00:03Z')},a,input,options);
 assert.deepEqual(calls,['status','initialize']);assert.equal(r.match.phase,'playing');assert.equal(r.match.deadline,'2026-12-30T01:00:14Z');assert.equal(r.match.readyCheck,undefined);
});
test('pilot fails closed when ready response missing or inconsistent; legacy ignores new action',async()=>{
 for(const check of [undefined,{a_ready:true,b_ready:false,starts_at:'2026-12-30T01:00:03Z'},{a_ready:true,b_ready:true,starts_at:null}]){
 const calls=[];const r=await privateDuel(async x=>{calls.push(x.p_action);return response(check)},a,input,options);assert.equal(r.ok,false);assert.deepEqual(calls,['status']);
 }
 const r=await privateDuel(()=>{throw Error('must not call')},a,{action:'ready',match:id});assert.deepEqual(r,{ok:false,reason:'invalid'});
});

test('resolved private pilot round has separate server start and full 10-second deadline',async()=>{
 const game={player:[{hp:80}],cpu:[{hp:70}],history:[{turn:1,playerHand:'rock',cpuHand:'scissors',outcome:1,damage:26}]};
 const response={ok:true,server_now:'2026-12-30T01:00:08Z',round_starts_at:'2026-12-30T01:00:10Z',match:{...m,status:'playing',turn:1,attempt_no:2,game,round_deadline:'2026-12-30T01:00:20Z'}};
 const r=await privateDuel(async()=>response,a,input,options);
 assert.equal(r.match.roundStartsAt,'2026-12-30T01:00:10Z');assert.equal(Date.parse(r.match.deadline)-Date.parse(r.match.roundStartsAt),10000);
 assert.equal(r.match.lastRound.playerHand,'rock');assert.equal(r.match.lastRound.cpuHand,'scissors');
 const legacy=await privateDuel(async()=>response,a,input);assert.equal(legacy.match.roundStartsAt,undefined);
});
