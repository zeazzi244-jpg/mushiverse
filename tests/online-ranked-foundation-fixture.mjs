// Disposable PostgreSQL integration; no production env/secrets. Every client operation uses actual authenticated RPC.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
const psql=async sql=>(await run('psql',['-v','ON_ERROR_STOP=1','-q','-A','-t','-c',sql])).stdout.trim();
const q=x=>x==null?'null':typeof x==='number'?String(x):"'"+String(x).replaceAll("'","''")+"'";
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [a,b,c,d]=[uid(5),uid(6),uid(3),uid(4)];
const as=async(u,query)=>JSON.parse(await psql("SET ROLE authenticated; SET request.jwt.claim.sub="+q(u??'')+"; SELECT "+query+";"));
const lobby=(u,act,card=null)=>as(u,'public.ranked_lobby_v2('+[act,card].map(q).join(',')+')');
const read=(u,scope,limit=30)=>as(u,'public.ranked_read_v2('+[scope,limit].map(q).join(',')+')');
const privateLobby=(u,act,card=null)=>as(u,'public.battle_private_lobby_v2('+[act,card,null].map(q).join(',')+')');
const friend=async(u,act,mid=null,rel=null,card=null)=>JSON.parse(await psql(
 'SET ROLE service_role; SELECT public.friend_duel_v1('+[u,act,mid,rel,card].map(q).join(',')+');'));
const finish=async(mid,winner,reason,hpa,hpb)=>JSON.parse(await psql('SELECT mushiverse_ranked_v2.accept_terminal('+[mid,winner,reason,hpa,hpb].map(q).join(',')+');'));
const scalar=sql=>psql('SELECT '+sql+';');
const deny=(sql)=>assert.rejects(()=>psql(sql),/permission denied/);
const why=(r,reason)=>assert.equal(r.reason,reason,JSON.stringify(r));
const state=(r,s)=>{assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.state,s,JSON.stringify(r));return r;};
const season="mushiverse_ranked_v2.season_of(clock_timestamp())";
const rating=(u,field='rating')=>scalar(field+' FROM mushiverse_ranked_v2.season_ratings WHERE season='+season+' AND user_id='+q(u));
const snapshot=()=>psql("SELECT jsonb_build_array((SELECT jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text) FROM public.gacha_earned_draws x),(SELECT jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text) FROM public.gacha_paid_draws x),(SELECT jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text) FROM public.user_follows x));");
const before=await snapshot();
const rel=await scalar('id FROM mushiverse_friends.pairs WHERE lo='+q(a)+' AND hi='+q(b));assert.ok(rel);
assert.equal(await scalar("mushiverse_ranked_v2.season_of('2026-12-31 14:59:59+00'::timestamptz)"),'2026-12-01');
assert.equal(await scalar("mushiverse_ranked_v2.season_of('2026-12-31 15:00:00+00'::timestamptz)"),'2027-01-01');
why(await lobby(a,'enqueue',1),'UNAVAILABLE');why(await read(a,'world'),'UNAVAILABLE');
why(await lobby(null,'enqueue',1),'AUTH_REQUIRED');why(await lobby(d,'enqueue',1),'AUTH_REQUIRED');
await deny("SET ROLE anon; SELECT public.ranked_lobby_v2('state',null)");
await deny("SET ROLE service_role; SELECT public.ranked_read_v2('world',30)");
await deny("SET ROLE authenticated; SELECT * FROM mushiverse_ranked_v2.reservations");
await deny("SET ROLE authenticated; SELECT * FROM mushiverse_ranked_v2.season_ratings");
await deny("SET ROLE service_role; SELECT mushiverse_ranked_v2.accept_terminal(null,null,'ko',1,0)");
await deny("SET ROLE authenticated; SELECT mushiverse_ranked_v2.accept_terminal(null,null,'ko',1,0)");
assert.equal(await scalar("NOT EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='mushiverse_ranked_v2')"),'t');
assert.equal(await scalar("bool_and(relrowsecurity) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='mushiverse_ranked_v2' AND relkind='r'"),'t');
await psql("UPDATE mushiverse_ranked_v2.config SET enabled=true; INSERT INTO mushiverse_ranked_v2.verified_country(user_id,country_code) VALUES ("+q(a)+",'JP'),("+q(b)+",'JP'),("+q(c)+",'GB')");
why(await lobby(a,'enqueue',2),'CARD_NOT_OWNED');why(await lobby(a,'unknown'),'INVALID');
const duplicate=await Promise.all([lobby(a,'enqueue',1),lobby(a,'enqueue',1)]);
assert.equal(duplicate.filter(x=>x.ok).length,1);why(duplicate.find(x=>!x.ok),'ALREADY_IN_BATTLE');
assert.equal(state(await lobby(a,'state'),'queued').yourCard.card_id,1);
why(await privateLobby(a,'create',1),'ALREADY_IN_BATTLE');
await assert.rejects(()=>friend(b,'invite',null,rel,2),/ALREADY_IN_BATTLE/);
await assert.rejects(()=>psql("INSERT INTO public.pvp_matches(mode,player_one) VALUES('random',"+q(a)+")"),/ALREADY_IN_BATTLE/);
await assert.rejects(()=>psql("SET ROLE authenticated; INSERT INTO mushiverse_ranked_v2.season_ratings(season,user_id,rating) VALUES("+season+","+q(a)+",99999)"),/permission denied/);
state(await lobby(a,'cancel'),null);
const priv=await privateLobby(a,'create',1);assert.ok(priv.ok);
why(await lobby(a,'enqueue',1),'ALREADY_IN_BATTLE');await privateLobby(a,'cancel');
const friendly=await friend(a,'invite',null,rel,1);assert.ok(friendly.ok);why(await lobby(b,'enqueue',2),'ALREADY_IN_BATTLE');
await friend(a,'cancel',friendly.match.id);
await psql('UPDATE mushiverse_online_v2.battle_system_config SET max_queue_size=1');
state(await lobby(a,'enqueue',1),'queued');why(await lobby(b,'enqueue',2),'SERVICE_BUSY');
await psql("UPDATE mushiverse_ranked_v2.reservations SET lease_until=clock_timestamp()-interval '1 second' WHERE user_id="+q(a));
state(await lobby(b,'enqueue',2),'queued');state(await lobby(a,'state'),null);state(await lobby(b,'cancel'),null);
await psql('UPDATE mushiverse_online_v2.battle_system_config SET max_queue_size=200');

await psql("UPDATE mushiverse_ranked_v2.season_ratings SET rating=1400 WHERE user_id="+q(b));
state(await lobby(a,'enqueue',1),'queued');state(await lobby(b,'enqueue',2),'queued');
state(await lobby(c,'enqueue',3),'paired');
assert.equal(state(await lobby(a,'state'),'paired').matchId,state(await lobby(c,'state'),'paired').matchId);
state(await lobby(b,'state'),'queued');state(await lobby(a,'cancel'),null);state(await lobby(c,'state'),null);state(await lobby(b,'cancel'),null);
await psql("UPDATE mushiverse_ranked_v2.season_ratings SET rating=1000 WHERE user_id="+q(b));
const pair=async(reverse=false)=>{
 const r=await Promise.all(reverse?[lobby(b,'enqueue',2),lobby(a,'enqueue',1)]:[lobby(a,'enqueue',1),lobby(b,'enqueue',2)]);
 assert.ok(r.every(x=>x.ok),JSON.stringify(r));const aa=state(await lobby(a,'state'),'paired'),bb=state(await lobby(b,'state'),'paired');
 assert.equal(aa.matchId,bb.matchId);return aa.matchId;
};
let mid=await pair();
await psql('UPDATE mushiverse_online_v2.battle_system_config SET max_active_matches=1');
why(await lobby(c,'enqueue',3),'SERVICE_BUSY');
await assert.rejects(()=>privateLobby(c,'create',3),/SERVICE_BUSY/);
await psql('UPDATE mushiverse_online_v2.battle_system_config SET max_active_matches=80');
why(await finish(mid,a,'ko',1,0),'INVALID_TERMINAL'); // pair reservation is not a played match
await psql("UPDATE mushiverse_ranked_v2.matches SET reservation_end=clock_timestamp()-interval '1 second' WHERE id="+q(mid));
state(await lobby(a,'state'),null);state(await lobby(b,'state'),null);
assert.equal(await scalar('status FROM mushiverse_ranked_v2.matches WHERE id='+q(mid)),'cancelled');

const startFixture=async matchId=>{
 // Only isolated DB owner simulates a verified combat-engine transition.
 await psql("BEGIN; UPDATE mushiverse_ranked_v2.matches SET status='playing',started_at=clock_timestamp() WHERE id="+q(matchId)+" AND status='reserved'; UPDATE mushiverse_ranked_v2.reservations SET state='playing',lease_until=null WHERE match_id="+q(matchId)+"; COMMIT;");
};
for(let i=0;i<4;i++){
 mid=await pair(i%2===1);await startFixture(mid);state(await lobby(a,'state'),'playing');
 why(await lobby(a,'cancel'),'MATCH_ALREADY_STARTED');
 why(await finish(mid,c,'ko',0,10),'INVALID_TERMINAL');
 why(await finish(mid,a,'ko',10,10),'INVALID_TERMINAL');
 why(await finish(mid,a,'disconnect',10,0),'INVALID_TERMINAL');
 const aIsA=await scalar('a='+q(a)+'::uuid FROM mushiverse_ranked_v2.matches WHERE id='+q(mid))==='t';
 const hp=[aIsA?23:0,aIsA?0:23];
 const results=await Promise.all([finish(mid,a,'ko',...hp),finish(mid,a,'ko',...hp)]);
 assert.ok(results.every(x=>x.ok));assert.equal(results.filter(x=>x.replayed===false).length,1);
 const applied=results.find(x=>!x.replayed);assert.equal(applied.rated,i<3);
 if(i===0){assert.equal(await rating(a),'1016');assert.equal(await rating(b),'984');}
 if(i===3){assert.equal(applied.deltaA,0);assert.equal(applied.deltaB,0);}
 state(await lobby(a,'state'),null);state(await lobby(b,'state'),null);
}
assert.equal(await rating(a,'rated_played'),'3');assert.equal(await rating(b,'rated_played'),'3');
assert.equal(await rating(a,'total_played'),'4');assert.equal(await rating(b,'total_played'),'4');
assert.equal(await scalar('applied_count FROM mushiverse_ranked_v2.pair_daily'),'3');
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.ranked_results'),'4');
assert.equal(await scalar('sum(rating) FROM mushiverse_ranked_v2.season_ratings WHERE user_id in('+q(a)+','+q(b)+')'),'2000');
const world=await read(a,'world');assert.ok(world.ok);assert.equal(world.rows.length,2);
assert.equal(world.rows[0].rank,1);assert.equal(world.own.rating,Number(await rating(a)));
assert.equal(world.rows[1].rank,2);assert.ok(!JSON.stringify(world).includes(a)&&!JSON.stringify(world).includes(b));
const domestic=await read(a,'domestic');assert.equal(domestic.rows.length,2);
assert.equal((await read(c,'domestic')).rows.length,0);why(await read(a,'world',101),'INVALID');
const history=await read(a,'history');assert.equal(history.history.length,4);
assert.equal(history.history.filter(x=>x.rated).length,3);assert.ok(history.history.every(x=>x.win));
assert.equal((await read(c,'history')).history.length,0);
await deny("SET ROLE authenticated; SELECT * FROM mushiverse_ranked_v2.ranked_results");
await deny("SET ROLE service_role; INSERT INTO mushiverse_ranked_v2.season_reward_ledger(season,user_id,rank_tier,bonus_free_coins) VALUES("+season+","+q(a)+",'gold',100)");
assert.equal(await scalar('count(*) FROM mushiverse_ranked_v2.season_reward_ledger'),'0');
assert.equal(await snapshot(),before);
console.log('PASS ranked V2 foundation: default off, authenticated/owner-only gates, actual card ownership, reciprocal exclusion/races, rating radius, free capacity, queue expiry, forged terminal denial, duplicate rating prevention, daily unordered pair cap, Elo, privacy-safe world/domestic/history and unchanged card/coin/follow fixtures.');
