// Real two-account ranked combat in disposable PG15 via shared trusted engine + owner-only rating trigger.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {rankedDuel} from '../supabase/functions/online-ranked-duel/controller.mjs';
import {privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
const run=promisify(execFile);
const psql=async sql=>(await run('psql',['-v','ON_ERROR_STOP=1','-q','-A','-t','-c',sql])).stdout.trim();
const q=x=>x==null?'null':typeof x==='number'||typeof x==='boolean'?String(x):"'"+String(typeof x==='object'?JSON.stringify(x):x).replaceAll("'","''")+"'";
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [a,b,c]=[uid(5),uid(6),uid(3)];
const as=async(u,query)=>JSON.parse(await psql('SET ROLE authenticated; SET request.jwt.claim.sub='+q(u??'')+'; SELECT '+query+';'));
const lobby=(u,act,card=null)=>as(u,'public.ranked_lobby_v2('+[act,card].map(q).join(',')+')');
const rematch=(u,mid)=>as(u,'public.ranked_rematch_v2('+q(mid)+')');
const read=(u,scope)=>as(u,'public.ranked_read_v2('+[scope,30].map(q).join(',')+')');
const privateLobby=(u,act,card=null,code=null)=>as(u,'public.battle_private_lobby_v2('+[act,card,code].map(q).join(',')+')');
const rpc=(mode)=>async args=>JSON.parse(await psql('SET ROLE service_role; SELECT public.battle_'+mode+'_combat_v2('+['p_uid','p_action','p_match','p_turn','p_hand','p_special','p_revision','p_game'].map(k=>q(args[k])).join(',')+');'));
const rankRPC=rpc('ranked'),privateRPC=rpc('private');
const call=(u,input,fn=rankRPC)=>rankedDuel(fn,u,input);
const status=(u,match)=>call(u,{action:'status',match});
const hand=(u,match,turn,hand,special=false)=>call(u,{action:'hand',match,turn,hand,special});
const match=r=>{assert.ok(r.ok,JSON.stringify(r));assert.equal(r.match.mode,'ranked');return r.match;};
const scalar=sql=>psql('SELECT '+sql+';');
const count=(schema,table,id)=>Number(scalar('count(*) FROM '+schema+'.'+table+' WHERE match_id='+q(id)));
const resultCount=async id=>Number(await scalar('count(*) FROM mushiverse_online_v2.battle_round_results WHERE match_id='+q(id)));
const why=(r,reason)=>assert.equal(r.reason,reason,JSON.stringify(r));
const snapshot=()=>psql("SELECT jsonb_build_array((SELECT jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text) FROM public.gacha_earned_draws x),(SELECT jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text) FROM public.gacha_paid_draws x),(SELECT jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text) FROM public.user_follows x));");
const before=await snapshot();
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.ranked_results'),'0','private combat has no Elo effects');
why(await lobby(a,'enqueue',1),'UNAVAILABLE');why(await rematch(a,uid(1)),'UNAVAILABLE');
 assert.equal((await lobby(a,'capabilities')).available,false);why(await lobby(a,'cards'),'UNAVAILABLE');
 why(await lobby(a,'capabilities',1),'INVALID');why(await lobby(null,'capabilities'),'AUTH_REQUIRED');
 assert.equal((await privateLobby(a,'capabilities')).available,true,'private already enabled, rank must remain gated');
await assert.rejects(()=>psql("SET ROLE authenticated; SELECT public.battle_ranked_combat_v2("+q(a)+",'status',"+q(uid(1))+")"),/permission denied/);
await assert.rejects(()=>psql("SET ROLE service_role; SELECT mushiverse_ranked_v2.accept_terminal(null,null,'ko',0,1)"),/permission denied/);
await psql("UPDATE mushiverse_ranked_v2.config SET enabled=true; INSERT INTO mushiverse_ranked_v2.verified_country(user_id,country_code) VALUES("+q(a)+",'JP'),("+q(b)+",'JP'),("+q(c)+",'GB')");
assert.equal((await lobby(a,'capabilities')).available,false,'rank combat flag still off');
 why(await lobby(a,'cards'),'UNAVAILABLE');
 const cards=new Map([[a,1],[b,2],[c,3]]);
async function paired(x,y,previous=null){
 const rr=previous?await Promise.all([rematch(x,previous),rematch(y,previous)]):await Promise.all([lobby(x,'enqueue',cards.get(x)),lobby(y,'enqueue',cards.get(y))]);
 assert.ok(rr.every(r=>r.ok),JSON.stringify(rr));
 const p=await lobby(x,'state'),v=await lobby(y,'state');
 assert.equal(p.state,'paired');assert.equal(v.state,'paired');assert.equal(p.matchId,v.matchId);assert.ok(p.matchId);
 return p.matchId;
}
let id=await paired(a,b);
assert.equal((await status(a,id)).ok,false,'rank combat gate off, private gate cannot enable rank');
assert.equal((await privateDuel(privateRPC,a,{action:'status',match:id})).ok,false,'private never reaches ranked room');
await psql('UPDATE mushiverse_ranked_v2.config SET combat_enabled=true; UPDATE mushiverse_online_v2.battle_system_config SET private_enabled=false');
const reservationsBefore=await scalar('jsonb_agg(to_jsonb(r) ORDER BY r.user_id) FROM mushiverse_ranked_v2.reservations r');
assert.equal((await lobby(a,'capabilities')).available,true);why(await privateLobby(a,'capabilities'),'UNAVAILABLE');
assert.deepEqual((await lobby(a,'cards')).cards,[{card_id:1,copies:2,rarity:'R'}]);
assert.deepEqual((await lobby(b,'cards')).cards,[{card_id:2,copies:1,rarity:'N'}]);
assert.deepEqual((await lobby(c,'cards')).cards,[{card_id:3,copies:1,rarity:'N'}]);
assert.equal(await scalar('jsonb_agg(to_jsonb(r) ORDER BY r.user_id) FROM mushiverse_ranked_v2.reservations r'),reservationsBefore,'capability and card discovery must not mutate queues');
let s=match(await status(a,id));
assert.ok(['a','b'].includes(s.seat));assert.notEqual(match(await status(b,id)).seat,s.seat);
await psql('UPDATE mushiverse_online_v2.battle_system_config SET private_enabled=true');assert.equal(s.phase,'playing');assert.equal(s.own.rarity,'R');assert.equal(s.own.level,2);
assert.equal((await status(c,id)).ok,false);
assert.equal((await privateDuel(privateRPC,a,{action:'status',match:id})).ok,false,'private never reaches initialized ranked');
assert.equal(await scalar('count(*) FROM mushiverse_online_v2.battle_active_players WHERE room_id='+q(id)),'0','rank retains separate reservations');
assert.equal(await scalar('mushiverse_ranked_v2.active_count(clock_timestamp())'),'1','ranked match counts once');
assert.ok(Date.parse(s.deadline)-Date.now()<=10000);
why(await privateLobby(a,'create',1),'ALREADY_IN_BATTLE');
await psql('UPDATE mushiverse_online_v2.battle_system_config SET max_active_matches=1');
why(await lobby(c,'enqueue',3),'SERVICE_BUSY');
// Existing private lobby can return SERVICE_BUSY directly or its protected DB exception, depending on bridge-start stage.
const cap=await Promise.allSettled([privateLobby(c,'create',3)]);
assert.ok(cap[0].status==='rejected'?/SERVICE_BUSY/.test(String(cap[0].reason)):cap[0].value.reason==='SERVICE_BUSY');
await assert.rejects(()=>psql("INSERT INTO public.pvp_matches(mode,player_one) VALUES('random',"+q(c)+")"),/SERVICE_BUSY/);
await psql('UPDATE mushiverse_online_v2.battle_system_config SET max_active_matches=80');
assert.equal((await call(a,{action:'hand',match:id,turn:0,hand:'rock',special:false,hp:999999})).reason,'invalid');
assert.equal(match(await hand(a,id,0,'rock')).selected,true);
let hidden=match(await status(b,id));assert.equal(hidden.opponentSelected,true);assert.equal(hidden.lastRound,null);assert.ok(!JSON.stringify(hidden).includes('"rock"'));
assert.equal(match(await hand(a,id,0,'paper')).selected,true); // immutable pick
const flaky=async args=>{if(args.p_action==='settle')throw Error('transport failure');return rankRPC(args)};
assert.equal((await call(b,{action:'hand',match:id,turn:0,hand:'scissors',special:false},flaky)).ok,false);
s=match(await status(a,id));assert.equal(s.turn,1);assert.ok(s.opponent.hp<s.opponent.maxHp);assert.equal(await resultCount(id),1);
async function win(mid,s0){
 let x=s0??match(await status(a,mid));
 for(let i=0;i<40&&x.phase==='playing';i++){
  const turn=x.turn;
  await Promise.all([hand(a,mid,turn,'rock',true),hand(b,mid,turn,'scissors')]);
  x=match(await status(a,mid));assert.equal(x.turn,turn+1);assert.equal(await resultCount(mid),x.resolvedTurns);
 }
 assert.equal(x.phase,'finished');assert.equal(x.winner,'you');assert.equal(x.finishReason,'ko');assert.equal(x.opponent.hp,0);
 assert.equal(match(await status(b,mid)).winner,'opponent');
 assert.equal((await lobby(a,'state')).state,null);assert.equal((await lobby(b,'state')).state,null);
 assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.ranked_results WHERE match_id='+q(mid)),'1');
 const countBefore=await resultCount(mid);await hand(a,mid,x.turn,'paper');
 assert.equal(await resultCount(mid),countBefore,'terminal replay cannot add rounds');
 return x;
}
await win(id,s);
why(await rematch(c,id),'MATCH_UNAVAILABLE');
let previous=id;
for(let i=1;i<4;i++){
 id=await paired(a,b,previous);assert.notEqual(id,previous);
 await win(id);previous=id;
}
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.ranked_results'),'4');
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.ranked_results WHERE rated'),'3');
assert.equal(await scalar('applied_count FROM mushiverse_ranked_v2.pair_daily'),'3');
assert.equal(await scalar('rated::text||\':\'||delta_a||\':\'||delta_b FROM mushiverse_ranked_v2.ranked_results WHERE match_id='+q(previous)),'false:0:0');
assert.equal((await read(a,'history')).history.length,4);
assert.equal((await read(a,'world')).rows.length,2);
assert.equal((await read(a,'domestic')).rows.length,2);
// Genuine private room never reaches rank wrapper or rating trigger.
await psql('TRUNCATE mushiverse_online_v2.room_join_attempts,mushiverse_online_v2.room_join_cooldowns');
const p=await privateLobby(a,'create',1);assert.ok(p.ok);
assert.equal((await status(a,p.room.id)).ok,false);
await privateLobby(a,'cancel');
// Reconnect, then disconnect victory for third opponent, with actual game HP still positive.
id=await paired(a,c);s=match(await status(a,id));assert.equal(s.phase,'playing');
const cSide=await scalar('CASE WHEN a='+q(c)+'::uuid THEN \'a\' ELSE \'b\' END FROM mushiverse_online_v2.battle_rooms WHERE id='+q(id));
assert.ok(['a','b'].includes(cSide));
await psql("UPDATE mushiverse_online_v2.battle_rooms SET "+cSide+"_last_seen=clock_timestamp()-interval '6 seconds',round_deadline=clock_timestamp()-interval '1 second' WHERE id="+q(id));
s=match(await status(a,id));assert.equal(s.awaitingReconnect,'opponent');assert.equal(s.deadline,null);
assert.ok(Date.parse(s.reconnectDeadline)-Date.now()<=15000);
const attempt=s.turn;
s=match(await call(c,{action:'heartbeat',match:id}));assert.equal(s.awaitingReconnect,null);assert.equal(s.turn,attempt+1);
assert.equal(match(await hand(a,id,attempt,'rock')).selected,false,'stale hand rejected');
await psql("UPDATE mushiverse_online_v2.battle_rooms SET "+cSide+"_last_seen=clock_timestamp()-interval '6 seconds',round_deadline=clock_timestamp()-interval '1 second' WHERE id="+q(id));
assert.equal(match(await status(a,id)).awaitingReconnect,'opponent');
await psql("UPDATE mushiverse_online_v2.battle_rooms SET reconnect_deadline=clock_timestamp()-interval '1 second' WHERE id="+q(id));
assert.equal(match(await call(c,{action:'claim_disconnect',match:id})).phase,'playing');
s=match(await call(a,{action:'claim_disconnect',match:id}));
assert.equal(s.phase,'finished');assert.equal(s.winner,'you');assert.equal(s.finishReason,'disconnect');assert.ok(s.opponent.hp>0&&s.own.hp>0);
assert.equal(await scalar('finish_reason FROM mushiverse_ranked_v2.ranked_results WHERE match_id='+q(id)),'disconnect');
assert.equal((await lobby(c,'state')).state,null);
// Both connected but deadline exceeded: no fabricated win or Elo.
id=await paired(b,c);match(await status(b,id));match(await status(c,id));
await psql("UPDATE mushiverse_online_v2.battle_rooms SET round_deadline=clock_timestamp()-interval '1 second',a_last_seen=clock_timestamp(),b_last_seen=clock_timestamp() WHERE id="+q(id));
s=match(await hand(b,id,0,'rock'));assert.equal(s.phase,'expired');assert.equal(s.winner,null);
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.ranked_results WHERE match_id='+q(id)),'0');
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.ranked_results'),'5');
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.season_reward_ledger'),'0');
assert.equal(await scalar("NOT EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname in('mushiverse_online_v2','mushiverse_ranked_v2'))"),'t');
assert.equal(await snapshot(),before);
console.log('PASS ranked V2 trusted combat: exact mode gates, real two-player shared-engine rounds and HP0, hidden picks, immediate/CAS resolution, 4 real rematches daily cap 3, terminal replay, 10s/15s reconnect/claim, no-contest and no production/asset mutation.');
