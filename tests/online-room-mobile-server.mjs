// Test-only loopback bridge: actual isolated PostgreSQL and production-candidate controller.
// Never starts against a non-fixture database, and never enters the web bundle.
import assert from 'node:assert/strict';
import http from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
import {rankedDuel} from '../supabase/functions/online-ranked-duel/controller.mjs';
assert.equal(process.env.PGDATABASE,'fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const run=promisify(execFile);
const psql=async sql=>(await run('psql',['-v','ON_ERROR_STOP=1','-q','-A','-t','-c',sql])).stdout.trim();
const q=x=>x==null?'null':typeof x==='number'||typeof x==='boolean'?String(x):"'"+String(typeof x==='object'?JSON.stringify(x):x).replaceAll("'","''")+"'";
const actors={'gacha-role-a':'00000000-0000-4000-8000-000000000005','gacha-role-b':'00000000-0000-4000-8000-000000000006'};
actors['00000000-0000-4000-8000-000000000005']=actors['gacha-role-a'];actors['00000000-0000-4000-8000-000000000006']=actors['gacha-role-b'];
const offline=new Set();
const pilot=process.env.ONLINE_PILOT_FIXTURE==='1';
const general=process.env.ONLINE_GENERAL_FIXTURE==='1';
const readyHandshake=(pilot||general)&&process.env.ONLINE_READY_FIXTURE==='1';
const rpc=async args=>JSON.parse(await psql('SET ROLE service_role; SELECT public.'+(pilot?'online_pilot_combat_v1':general?'general_friend_combat_v1':'battle_private_combat_v2')+'('+['p_uid','p_action','p_match','p_turn','p_hand','p_special','p_revision','p_game'].map(k=>q(args[k])).join(',')+');'));
const rankedRpc=async args=>JSON.parse(await psql('SET ROLE service_role; SELECT public.battle_ranked_combat_v2('+['p_uid','p_action','p_match','p_turn','p_hand','p_special','p_revision','p_game'].map(k=>q(args[k])).join(',')+');'));
const rankedApi=async (u,kind,p)=>{
 const definitions={rankLobby:['ranked_lobby_v2',['p_action','p_card']],rankRead:['ranked_read_v2',['p_scope','p_limit']],rankVisibility:['ranked_visibility_v2',['p_action','p_share_world','p_share_domestic']],rankRematch:['ranked_rematch_v2',['p_previous']]};
 const def=definitions[kind];assert.ok(def);
 return JSON.parse(await psql('SET ROLE authenticated; SET request.jwt.claim.sub='+q(u)+'; SELECT public.'+def[0]+'('+def[1].map(k=>q(p[k])).join(',')+');'))
};
const socialRpc={
 get_social_overview:[],search_user_by_friend_code:['p_code'],send_friend_request:['p_target_code'],
 respond_friend_request:['p_id','p_action'],remove_friend:['p_friend_id'],block_user:['p_target_id'],
 unblock_user:['p_target_id'],update_presence_visibility:['p_visibility'],submit_invite_code:['p_invite_code'],
 invite_friend_to_battle:['p_friend_id','p_card_id'],respond_battle_invite:['p_invite_id','p_action','p_card_id'],
 request_friend_rematch:['p_previous']};
const socialApi=async (u,name,p)=>{
 const keys=socialRpc[name];if(!Array.isArray(keys))throw Error('unknown fixture social endpoint');
 return JSON.parse(await psql('SET ROLE authenticated; SET request.jwt.claim.sub='+q(u)+'; SELECT public.'+name+'('+keys.map(k=>q(p[k])).join(',')+');'));
};
const lobby=async (u,p)=>JSON.parse(await psql('SET ROLE authenticated; SET request.jwt.claim.sub='+q(u)+'; SELECT public.'+(pilot?'online_pilot_lobby_v1':'battle_private_lobby_v2')+'('+[p.p_action,p.p_card,p.p_code].map(q).join(',')+');'));
async function control(r){
 if(r.action==='enable'||r.action==='disable'){
  const v=r.action==='enable'?'true':'false';
  await psql('update mushiverse_online_v2.battle_system_config set private_enabled='+v+',combat_enabled='+v);if(pilot)await psql('update mushiverse_online_pilot.config set enabled='+v);return {ok:true}
 }
 if(r.action==='passphrase-enable'){
  await psql('update mushiverse_online_v2.battle_system_config set passphrase_enabled=true');return {ok:true};
 }
 if(r.action==='fill-admission-budget'){
  const u=actors[r.owner];assert.ok(u);
  await psql("insert into mushiverse_online_v2.room_join_attempts(uid,at) select "+q(u)+",clock_timestamp() from generate_series(1,5)");
  return {ok:true};
 }
 if(r.action==='passphrase-audit'){
  const token=r.token;assert.match(token,/^v3:[0-9a-f]{64}$/);
  const row=JSON.parse(await psql("select jsonb_build_object('keyIsPeppered',passphrase_key<>decode(substr("+q(token)+",4),'hex'),'hasKey',passphrase_key is not null,'secretRls',(select relrowsecurity from pg_class where oid='mushiverse_online_v2.passphrase_pepper'::regclass),'authRead',has_table_privilege('authenticated','mushiverse_online_v2.passphrase_pepper','SELECT'),'serviceRead',has_table_privilege('service_role','mushiverse_online_v2.passphrase_pepper','SELECT'),'authRoomRead',has_table_privilege('authenticated','mushiverse_online_v2.battle_rooms','SELECT')) from mushiverse_online_v2.battle_rooms where status='waiting' and passphrase_key is not null"));
  const legacy=await psql("select code from mushiverse_online_v2.battle_rooms where status='waiting' and passphrase_key is not null");
  const wrong=await lobby(actors['gacha-role-b'],{p_action:'join',p_card:2,p_code:legacy});
  return {...row,legacyBypass:wrong.ok===true};
 }
 if(r.action==='social-enable'){
  await psql("CREATE OR REPLACE FUNCTION mushiverse_social_v2.enabled() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS 'SELECT true'");return {ok:true};
 }
 if(r.action==='social-summary'){
  return {ok:true,records:Number(await psql('select count(*) from mushiverse_social_v2.invite_reward_ledger')),pending:Number(await psql("select count(*) from mushiverse_social_v2.invite_reward_ledger where reward_status='pending'")),qualified:Number(await psql('select count(*) from mushiverse_social_v2.invite_reward_ledger where qualified_at is not null')),payoutEnabled:(await psql('select mushiverse_social_v2.referral_payout_enabled()'))==='t'};
 }
 if(r.action==='rank-enable'||r.action==='rank-disable'){
  const v=r.action==='rank-enable'?'true':'false';
  await psql('update mushiverse_ranked_v2.config set enabled='+v+',combat_enabled='+v);return {ok:true}
 }
 if(r.action==='rank-country-a'){
  await psql("insert into mushiverse_ranked_v2.verified_country(user_id,country_code) values("+q(actors['gacha-role-a'])+",'JP') on conflict(user_id) do nothing");return {ok:true}
 }
 if(r.action==='rank-summary'){
  return {ok:true,rankedResults:Number(await psql('select count(*) from mushiverse_ranked_v2.ranked_results')),ratingSum:Number(await psql('select coalesce(sum(rating),0) from mushiverse_ranked_v2.season_ratings')),visibilityRows:Number(await psql('select count(*) from mushiverse_ranked_v2.visibility')),reservations:Number(await psql('select count(*) from mushiverse_ranked_v2.reservations')),rewardRows:Number(await psql('select count(*) from mushiverse_ranked_v2.season_reward_ledger'))}
 }
 if(r.action==='offline'||r.action==='online'){assert.ok(actors[r.owner]);if(r.action==='offline')offline.add(r.owner);else offline.delete(r.owner);return {ok:true}}
 if(r.action==='force-reconnect'){
  await psql("update mushiverse_online_v2.battle_rooms set b_last_seen=clock_timestamp()-interval '6 seconds',round_deadline=clock_timestamp()-interval '1 second' where status='playing'");
  return {ok:true}
 }
 if(r.action==='round-timing'&&readyHandshake){
  return JSON.parse(await psql("select jsonb_build_object('choiceSeconds',extract(epoch from r.round_deadline-c.round_starts_at),'resultSecondsLeft',greatest(0,extract(epoch from c.round_starts_at-clock_timestamp())),'pendingPicks',(select count(*) from mushiverse_online_v2.battle_round_picks p where p.match_id=r.id and p.round_no=r.attempt_no)) from mushiverse_online_v2.battle_rooms r join "+(general?'mushiverse_online_v2.private_ready_checks':'mushiverse_online_pilot.ready_checks')+" c on c.match_id=r.id where r.status='playing'"));
 }
 if(r.action==='summary')return {ok:true,earned:Number(await psql('select count(*) from public.gacha_earned_draws')),paid:Number(await psql('select count(*) from public.gacha_paid_draws')),follows:Number(await psql('select count(*) from public.user_follows')),active:Number(await psql('select count(*) from mushiverse_online_v2.battle_active_players')),results:Number(await psql('select count(*) from mushiverse_online_v2.battle_round_results'))};
 throw Error('invalid control')
}
const server=http.createServer(async(req,res)=>{
 const finish=(r)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(r))};
 try{
  if(req.method!=='POST')throw Error('invalid method');
  let text='';for await(const c of req){text+=c;if(text.length>4096)throw Error('body too large')}
  const r=JSON.parse(text);
  if(req.url==='/control')return finish(await control(r));
  if(req.url!=='/api'||!actors[r.owner]||offline.has(r.owner))return finish({error:'fixture offline'});
  const u=actors[r.owner];
  if(r.kind==='lobby')return finish({data:await lobby(u,r.payload)});
  if(r.kind==='social')return finish({data:await socialApi(u,r.name,r.payload??{})});
  if(r.kind==='combat')return finish({data:await privateDuel(rpc,u,r.payload,{readyHandshake,extendedRoster:general})});
  if(r.kind==='rankCombat')return finish({data:await rankedDuel(rankedRpc,u,r.payload)});
  if(['rankLobby','rankRead','rankVisibility','rankRematch'].includes(r.kind))return finish({data:await rankedApi(u,r.kind,r.payload)});
  throw Error('invalid request')
 }catch(e){console.error('fixture request failure',String(e));finish({error:'fixture error'})}
});
server.listen(0,'127.0.0.1',()=>console.log('READY '+server.address().port));
