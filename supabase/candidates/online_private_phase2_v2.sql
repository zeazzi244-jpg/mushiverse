-- V2 phase 2: isolated, additive private-combat candidate after phase1.
-- Same trusted solo engine as CPU and existing friend duel. No ranked/reward/Realtime.
begin;
alter table mushiverse_online_v2.battle_rooms
 add column game jsonb,
 add column turn int not null default 0 check(turn>=0),
 add column revision int not null default 0 check(revision>=0),
 add column round_deadline timestamptz,
 add column attempt_no int not null default 1 check(attempt_no>=1),
 add column a_last_seen timestamptz, add column b_last_seen timestamptz,
 add column paused_for uuid, add column reconnect_deadline timestamptz,
 add column disconnect_winner uuid,
 add constraint online_pause_participant check(paused_for is null or paused_for in(a,b)),
 add constraint online_disconnect_winner_participant check(disconnect_winner is null or disconnect_winner in(a,b));
create table mushiverse_online_v2.battle_round_picks(
 match_id uuid not null references mushiverse_online_v2.battle_rooms(id) on delete cascade,
 round_no int not null check(round_no>=1),
 user_id uuid not null references auth.users(id) on delete cascade,
 hand text not null check(hand in('rock','scissors','paper')),
 special boolean not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(match_id,round_no,user_id));
create table mushiverse_online_v2.battle_round_results(
 match_id uuid not null references mushiverse_online_v2.battle_rooms(id) on delete cascade,
 round_no int not null check(round_no>=1),
 event jsonb not null, hp_a_after int not null check(hp_a_after>=0),
 hp_b_after int not null check(hp_b_after>=0), created_at timestamptz not null default clock_timestamp(),
 primary key(match_id,round_no));
alter table mushiverse_online_v2.battle_round_picks enable row level security;
alter table mushiverse_online_v2.battle_round_results enable row level security;
revoke all on mushiverse_online_v2.battle_round_picks,mushiverse_online_v2.battle_round_results from public,anon,authenticated,service_role;
-- Neither picks nor private results is added to a publication in this phase.
-- Safe client result-only Realtime is a separate phase, not a polling-to-publication shortcut.
create function mushiverse_online_v2.internal_match(m mushiverse_online_v2.battle_rooms) returns jsonb
language sql stable security invoker set search_path='' as $$
 select to_jsonb(m)||jsonb_build_object(
 'a_hand',(select hand from mushiverse_online_v2.battle_round_picks where match_id=m.id and round_no=m.attempt_no and user_id=m.a),
 'a_special',(select special from mushiverse_online_v2.battle_round_picks where match_id=m.id and round_no=m.attempt_no and user_id=m.a),
 'b_hand',(select hand from mushiverse_online_v2.battle_round_picks where match_id=m.id and round_no=m.attempt_no and user_id=m.b),
 'b_special',(select special from mushiverse_online_v2.battle_round_picks where match_id=m.id and round_no=m.attempt_no and user_id=m.b))
$$;
revoke all on function mushiverse_online_v2.internal_match(mushiverse_online_v2.battle_rooms) from public,anon,authenticated,service_role;
-- ONLY trusted service role; browser cannot call this RPC. Edge verifies auth.getUser;
-- user ID is never accepted from Edge request body. Returned raw picks are internal only.
create function public.battle_private_combat_v2(
 p_uid uuid,p_action text,p_match uuid,p_turn int default null,p_hand text default null,
 p_special boolean default null,p_revision int default null,p_game jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m mushiverse_online_v2.battle_rooms%rowtype; t timestamptz; state jsonb; evt jsonb;
 both_picked boolean; ha int;hb int; peer uuid; peer_seen timestamptz;
 denied constant jsonb:='{"ok":false,"reason":"unavailable"}';
 invalid constant jsonb:='{"ok":false,"reason":"invalid"}';
begin
 if p_uid is null or p_match is null or p_action is null or p_action not in('status','heartbeat','claim_disconnect','hand','initialize','settle')
  or not mushiverse_friends.eligible(p_uid) then return denied;end if;
 perform pg_advisory_xact_lock(726061,1);
 t:=clock_timestamp();
 if not exists(select 1 from mushiverse_online_v2.battle_system_config where id=1 and private_enabled and combat_enabled) then return denied;end if;
 perform mushiverse_online_v2.sweep(t);
 select * into m from mushiverse_online_v2.battle_rooms where id=p_match and p_uid in(a,b) for update;
 if not found or m.b is null then return denied;end if;
 if not mushiverse_friends.eligible(m.a) or not mushiverse_friends.eligible(m.b)
 or exists(select 1 from mushiverse_friends.blocks z where (z.blocker=m.a and z.blocked=m.b) or(z.blocker=m.b and z.blocked=m.a)) then
  if m.status in('ready','playing') then
   update mushiverse_online_v2.battle_rooms set status='cancelled',revision=revision+1 where id=m.id;
   delete from mushiverse_online_v2.battle_active_players where room_id=m.id;
  end if;
  return '{"ok":false,"reason":"ended"}';
 end if;
 state:=mushiverse_online_v2.internal_match(m);
 both_picked:=state->>'a_hand' is not null and state->>'b_hand' is not null;
 -- Each participant heartbeat is derived from server time, never client timestamps.
 -- Reconnect is an attempt reset, not a damage round. Old pending hands stay
 -- private forever and are never used by a later attempt or a stale retry.
 if m.status='playing' then
  if p_action in('status','heartbeat','hand','claim_disconnect') then
   if m.paused_for is null or m.paused_for<>p_uid or m.reconnect_deadline>t then
    update mushiverse_online_v2.battle_rooms set
     a_last_seen=case when a=p_uid then t else a_last_seen end,
     b_last_seen=case when b=p_uid then t else b_last_seen end
     where id=m.id returning * into m;
   end if;
  end if;
  if m.paused_for=p_uid and m.reconnect_deadline>t and p_action in('status','heartbeat') then
   update mushiverse_online_v2.battle_rooms set paused_for=null,reconnect_deadline=null,
    attempt_no=attempt_no+1,round_deadline=t+interval '10 seconds',
    revision=revision+1 where id=m.id returning * into m;
   both_picked:=false;
  elsif m.paused_for is null and m.round_deadline<=t and not both_picked then
   peer:=case when p_uid=m.a then m.b else m.a end;
   peer_seen:=case when p_uid=m.a then m.b_last_seen else m.a_last_seen end;
   if peer_seen<=t-interval '5 seconds' then
    update mushiverse_online_v2.battle_rooms set paused_for=peer,reconnect_deadline=t+interval '15 seconds',
     round_deadline=null,revision=revision+1 where id=m.id returning * into m;
   else
    update mushiverse_online_v2.battle_rooms set status='expired',revision=revision+1 where id=m.id returning * into m;
    delete from mushiverse_online_v2.battle_active_players where room_id=m.id;
   end if;
  end if;
 end if;
 if p_action in('status','heartbeat') then null;
 elsif p_action='claim_disconnect' then
  if m.status='playing' and m.paused_for is not null and m.paused_for<>p_uid and m.reconnect_deadline<=t then
   update mushiverse_online_v2.battle_rooms set status='finished',disconnect_winner=p_uid,
    round_deadline=null,revision=revision+1 where id=m.id returning * into m;
   delete from mushiverse_online_v2.battle_active_players where room_id=m.id;
  end if;
 elsif p_action='initialize' then
  if m.status='ready' and p_revision=m.revision then
   if not exists(select 1 from mushiverse_online_v2.private_roster(m.a) c where c.card_id=(m.a_card->>'card_id')::int)
    or not exists(select 1 from mushiverse_online_v2.private_roster(m.b) c where c.card_id=(m.b_card->>'card_id')::int) then
    update mushiverse_online_v2.battle_rooms set status='cancelled',revision=revision+1 where id=m.id returning * into m;
    delete from mushiverse_online_v2.battle_active_players where room_id=m.id;
   else
    if jsonb_typeof(p_game) is distinct from 'object' or p_game->>'turn' is distinct from '0'
     or p_game->>'winner' is not null or jsonb_typeof(p_game->'player') is distinct from 'array'
     or jsonb_typeof(p_game->'cpu') is distinct from 'array' then return invalid;end if;
    if jsonb_array_length(p_game->'player')<>1 or jsonb_array_length(p_game->'cpu')<>1
     or p_game->'player'->0->>'rarity' is distinct from m.a_card->>'rarity'
     or p_game->'cpu'->0->>'rarity' is distinct from m.b_card->>'rarity'
     or coalesce((p_game->'player'->0->>'hp')::int,0)<=0 or coalesce((p_game->'cpu'->0->>'hp')::int,0)<=0 then return invalid;end if;
    update mushiverse_online_v2.battle_rooms set status='playing',game=p_game,
     round_deadline=t+interval '10 seconds',expires_at=t+interval '30 minutes',a_last_seen=t,b_last_seen=t,revision=revision+1
     where id=m.id returning * into m;
    update mushiverse_online_v2.battle_active_players set state='playing' where room_id=m.id;
   end if;
  end if;
 elsif p_action='hand' then
  if p_hand is null or p_hand not in('rock','scissors','paper') or p_special is null or p_turn is null or p_turn<0 then return invalid;end if;
  if m.status='playing' and m.paused_for is null and m.attempt_no-1=p_turn and m.round_deadline>t then
   insert into mushiverse_online_v2.battle_round_picks(match_id,round_no,user_id,hand,special,created_at)
   values(m.id,m.attempt_no,p_uid,p_hand,p_special,t) on conflict do nothing;
   if found then update mushiverse_online_v2.battle_rooms set revision=revision+1 where id=m.id returning * into m;end if;
  end if;
 elsif p_action='settle' then
  if m.status='playing' and m.paused_for is null and m.revision=p_revision and both_picked then
   if jsonb_typeof(p_game) is distinct from 'object' or p_game->>'turn' is distinct from (m.turn+1)::text
     or jsonb_typeof(p_game->'player') is distinct from 'array' or jsonb_typeof(p_game->'cpu') is distinct from 'array'
     or jsonb_typeof(p_game->'history') is distinct from 'array' then return invalid;end if;
   if jsonb_array_length(p_game->'player')<>1 or jsonb_array_length(p_game->'cpu')<>1
     or jsonb_array_length(p_game->'history')<1 then return invalid;end if;
   evt:=p_game->'history'->(-1);
   ha:=(p_game->'player'->0->>'hp')::int;hb:=(p_game->'cpu'->0->>'hp')::int;
   if evt->>'playerHand' is distinct from state->>'a_hand' or evt->>'cpuHand' is distinct from state->>'b_hand'
    or evt->>'turn' is distinct from (m.turn+1)::text or ha is null or hb is null or ha<0 or hb<0 or(ha=0 and hb=0)
    or p_game->>'winner' is distinct from (case when hb=0 then 'player' when ha=0 then 'cpu' else null end) then return invalid;end if;
   insert into mushiverse_online_v2.battle_round_results(match_id,round_no,event,hp_a_after,hp_b_after)
    values(m.id,m.attempt_no,evt,ha,hb);
   update mushiverse_online_v2.battle_rooms set game=p_game,turn=turn+1,attempt_no=attempt_no+1,revision=revision+1,
    status=case when p_game->>'winner' is null then 'playing' else 'finished' end,
    round_deadline=case when p_game->>'winner' is null then t+interval '10 seconds' else null end
    where id=m.id returning * into m;
   if m.status='finished' then delete from mushiverse_online_v2.battle_active_players where room_id=m.id;end if;
  end if;
 end if;
 return jsonb_build_object('ok',true,'match',mushiverse_online_v2.internal_match(m),'server_now',clock_timestamp());
end$$;
revoke all on function public.battle_private_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb) from public,anon,authenticated;
grant execute on function public.battle_private_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb) to service_role;
commit;
