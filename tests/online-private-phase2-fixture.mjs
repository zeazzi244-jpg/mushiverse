// Private phase2 actual PostgreSQL + trusted solo-engine adapter. No production keys.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
const run=promisify(execFile);
const psql=async sql=>(await run('psql',['-v','ON_ERROR_STOP=1','-q','-A','-t','-c',sql])).stdout.trim();
const q=x=>x==null?'null':typeof x==='number'||typeof x==='boolean'?String(x):"'"+String(typeof x==='object'?JSON.stringify(x):x).replaceAll("'","''")+"'";
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [a,b,c]=[uid(5),uid(6),uid(3)];
const lobby=async (u,act,card=null,code=null)=>JSON.parse(await psql(
 'SET ROLE authenticated; SET request.jwt.claim.sub='+q(u)+'; SELECT public.battle_private_lobby_v2('+[act,card,code].map(q).join(',')+');'));
const rpc=async args=>JSON.parse(await psql('SET ROLE service_role; SELECT public.battle_private_combat_v2('+['p_uid','p_action','p_match','p_turn','p_hand','p_special','p_revision','p_game'].map(k=>q(args[k])).join(',')+');'));
const call=(uid,input,fn=rpc)=>privateDuel(fn,uid,input);
const take=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r.match};
const status=(u,match)=>call(u,{action:'status',match});
const hand=(u,match,turn,hand,special=false)=>call(u,{action:'hand',match,turn,hand,special});
const count=async (table,id)=>Number(await psql('select count(*) from mushiverse_online_v2.'+table+' where match_id='+q(id)));
async function pair(){
 await psql('TRUNCATE mushiverse_online_v2.room_join_attempts,mushiverse_online_v2.room_join_cooldowns');
 const r=await lobby(a,'create',1);assert.ok(r.ok,JSON.stringify(r));
 const j=await lobby(b,'join',2,r.room.code);assert.ok(j.ok,JSON.stringify(j));assert.equal(j.room.id,r.room.id);
 return r.room.id;
}
await psql('update mushiverse_online_v2.battle_system_config set private_enabled=true');
assert.equal(await psql("SELECT NOT EXISTS(SELECT 1 FROM pg_publication_tables WHERE tablename='battle_round_picks' AND schemaname='mushiverse_online_v2')"),'t');
await assert.rejects(()=>psql("SET ROLE authenticated; SELECT * FROM mushiverse_online_v2.battle_round_picks"),/permission denied/);
await assert.rejects(()=>psql("SET ROLE authenticated; SELECT * FROM mushiverse_online_v2.battle_round_results"),/permission denied/);
await assert.rejects(()=>psql("SET ROLE authenticated; SELECT public.battle_private_combat_v2("+q(a)+",'status',null)"),/permission denied/);
// Real concurrent friend/private admission across the shared advisory lock.
const rel=await psql('SELECT id FROM mushiverse_friends.pairs WHERE lo='+q(a)+' AND hi='+q(b));
const invite=()=>psql('SET ROLE service_role; SELECT public.friend_duel_v1('+[b,'invite',null,rel,2].map(q).join(',')+');').then(JSON.parse);
const race=await Promise.allSettled([lobby(a,'create',1),invite()]);
const successful=race.filter(x=>x.status==='fulfilled'&&x.value.ok);
assert.equal(successful.length,1);
if(race[0].status==='fulfilled'&&race[0].value.ok)await lobby(a,'cancel');
else{
 assert.equal(race[0].value.reason,'ALREADY_IN_BATTLE');
 const mid=race[1].value.match.id;
 await psql('SET ROLE service_role; SELECT public.friend_duel_v1('+[b,'cancel',mid].map(q).join(',')+');');
}
let id=await pair();assert.equal((await status(a,id)).ok,false,'default combat disabled');
await psql('update mushiverse_online_v2.battle_system_config set combat_enabled=true');
let s=take(await status(a,id));assert.equal(s.phase,'playing');assert.equal(s.seat,'a');assert.equal(s.own.rarity,'R');assert.equal(s.own.level,2);
assert.ok(Date.parse(s.deadline)-Date.now()<=10000);assert.equal(s.own.hp,s.own.maxHp);
assert.equal((await status(c,id)).ok,false);
assert.equal((await call(a,{action:'status',match:id,user_id:b})).reason,'invalid');
assert.equal((await call(a,{action:'hand',match:id,turn:0,hand:'rock',special:false,hp:999999})).reason,'invalid');
assert.equal(take(await status(b,id)).seat,'b');assert.equal(take(await status(b,id)).opponent.rarity,'R');
await assert.rejects(invite,/ALREADY_IN_BATTLE/);
let one=take(await hand(a,id,0,'rock'));assert.equal(one.selected,true);assert.equal(one.lastRound,null);
let other=take(await status(b,id));assert.equal(other.opponentSelected,true);assert.equal(other.lastRound,null);
assert.ok(!JSON.stringify(other).includes('"rock"'));
assert.equal(take(await hand(a,id,0,'paper',true)).selected,true);
let skipped=false;
const broken=async args=>{if(args.p_action==='settle'){skipped=true;throw Error('connection gone')}return rpc(args)};
assert.equal((await call(b,{action:'hand',match:id,turn:0,hand:'scissors',special:false},broken)).ok,false);
assert.ok(skipped);
s=take(await status(a,id));assert.equal(s.turn,1);assert.equal(s.lastRound.playerHand,'rock');assert.equal(s.lastRound.cpuHand,'scissors');
assert.ok(s.lastRound.damage>0);assert.ok(s.opponent.hp<s.opponent.maxHp);
assert.equal(await count('battle_round_results',id),1);
assert.equal(take(await hand(b,id,0,'paper')).turn,1);
for(let i=0;i<40&&s.phase==='playing';i++){
 const turn=s.turn;
 await Promise.all([hand(a,id,turn,'rock',true),hand(b,id,turn,'scissors')]);
 s=take(await status(a,id));assert.equal(s.turn,turn+1);
 assert.equal(await count('battle_round_results',id),s.resolvedTurns);
}
assert.equal(s.phase,'finished');assert.equal(s.opponent.hp,0);assert.equal(s.winner,'you');assert.equal(s.finishReason,'ko');
assert.equal(take(await status(b,id)).winner,'opponent');assert.equal((await lobby(a,'state')).room,null);
assert.equal((await lobby(b,'state')).room,null);
const resultCount=await count('battle_round_results',id);await hand(a,id,s.turn,'rock');assert.equal(await count('battle_round_results',id),resultCount);
// Reconnect: no late move in stale attempt, no damage for abandoned attempt.
id=await pair();s=take(await status(a,id));
assert.equal(take(await hand(a,id,0,'paper')).selected,true);
await psql("update mushiverse_online_v2.battle_rooms set b_last_seen=clock_timestamp()-interval '6 seconds',round_deadline=clock_timestamp()-interval '1 second' where id="+q(id));
s=take(await status(a,id));assert.equal(s.awaitingReconnect,'opponent');assert.equal(s.deadline,null);
assert.ok(Date.parse(s.reconnectDeadline)-Date.now()<=15000);
assert.equal(take(await call(a,{action:'claim_disconnect',match:id})).phase,'playing');
assert.equal((await lobby(b,'state')).room.id,id);
s=take(await call(b,{action:'heartbeat',match:id}));assert.equal(s.awaitingReconnect,null);assert.equal(s.turn,1);assert.equal(s.resolvedTurns,0);assert.equal(s.selected,false);
assert.equal(take(await hand(a,id,0,'rock')).selected,false);
assert.equal(await count('battle_round_results',id),0);
await Promise.all([hand(a,id,1,'rock'),hand(b,id,1,'scissors')]);
s=take(await status(a,id));assert.equal(s.resolvedTurns,1);assert.equal(s.lastRound.cpuHand,'scissors');assert.equal(await count('battle_round_results',id),1);
await lobby(a,'cancel');
// Expired reconnect can only be claimed by other participant, no fake KO.
id=await pair();s=take(await status(a,id));
await psql("update mushiverse_online_v2.battle_rooms set b_last_seen=clock_timestamp()-interval '6 seconds',round_deadline=clock_timestamp()-interval '1 second' where id="+q(id));
assert.equal(take(await status(a,id)).awaitingReconnect,'opponent');
await psql("update mushiverse_online_v2.battle_rooms set reconnect_deadline=clock_timestamp()-interval '1 second' where id="+q(id));
assert.equal(take(await call(b,{action:'heartbeat',match:id})).awaitingReconnect,'you');
assert.equal(take(await call(b,{action:'claim_disconnect',match:id})).phase,'playing');
s=take(await call(a,{action:'claim_disconnect',match:id}));
assert.equal(s.phase,'finished');assert.equal(s.winner,'you');assert.equal(s.finishReason,'disconnect');assert.ok(s.opponent.hp>0);
assert.equal(await count('battle_round_results',id),0);assert.equal((await lobby(b,'state')).room,null);
// Both connected yet deadline passed: no late hand, no fabricated damage or winner.
id=await pair();await status(a,id);await status(b,id);
await psql("update mushiverse_online_v2.battle_rooms set round_deadline=clock_timestamp()-interval '1 second',a_last_seen=clock_timestamp(),b_last_seen=clock_timestamp() where id="+q(id));
s=take(await hand(a,id,0,'rock'));assert.equal(s.phase,'expired');assert.equal(s.winner,null);assert.equal(await count('battle_round_picks',id),0);
assert.equal(await psql("select count(*) from public.gacha_earned_draws"),'3');
assert.equal(await psql("select count(*) from public.gacha_paid_draws"),'1');
assert.equal(await psql("select count(*) from public.user_follows"),'1');
console.log('PASS V2 phase2: real two-account lobby-to-combat, immediate simultaneous resolution, hidden choices, CAS replay, HP0, 10-second strict deadline, 15-second reconnect/restart, stale request blocked, disconnect claim and zero asset mutations.');
