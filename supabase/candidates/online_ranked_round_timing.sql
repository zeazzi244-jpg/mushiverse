-- Isolated candidate. Existing gates, privileges and CPU timing are preserved.
begin;
create or replace function mushiverse_online_v2.combat_core_v2(
 p_mode text,p_uid uuid,p_action text,p_match uuid,p_turn int default null,p_hand text default null,
 p_special boolean default null,p_revision int default null,p_game jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m mushiverse_online_v2.battle_rooms%rowtype; t timestamptz; state jsonb; evt jsonb;
 both_picked boolean; ha int;hb int; peer uuid; peer_seen timestamptz;
 denied constant jsonb:='{"ok":false,"reason":"unavailable"}';
 invalid constant jsonb:='{"ok":false,"reason":"invalid"}';
begin
 if p_uid is null or p_match is null or p_action is null or p_action not in('status','heartbeat','claim_disconnect','hand','initialize','settle')
  or not mushiverse_friends.eligible(p_uid) then return denied;end if;
 perform pg_advisory_xact_lock(726061,1);
 t:=clock_timestamp();
 if p_mode='private' then
  if not exists(select 1 from mushiverse_online_v2.battle_system_config where id=1 and private_enabled and combat_enabled) then return denied;end if;
 elsif p_mode='ranked' then
  if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled and combat_enabled) then return denied;end if;
 else return denied;end if;
 perform mushiverse_online_v2.sweep(t);
 select * into m from mushiverse_online_v2.battle_rooms where id=p_match and battle_rooms.mode=p_mode and p_uid in(a,b) for update;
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
    attempt_no=attempt_no+1,round_deadline=t+case when p_mode='ranked' then interval '30 seconds' else interval '10 seconds' end,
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
   if mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int) is null
    or mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int) is null then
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
     round_deadline=t+case when p_mode='ranked' then interval '30 seconds' else interval '10 seconds' end,expires_at=t+interval '30 minutes',a_last_seen=t,b_last_seen=t,revision=revision+1
     where id=m.id returning * into m;
    update mushiverse_online_v2.battle_active_players set state='playing' where room_id=m.id;
   end if;
  end if;
 elsif p_action='hand' then
  if p_hand is null or p_hand not in('rock','scissors','paper') or p_special is null or p_turn is null or p_turn<0 then return invalid;end if;
  if m.status='playing' and m.paused_for is null and m.attempt_no-1=p_turn and m.round_deadline>t and (p_mode<>'ranked' or t>=m.round_deadline-interval '30 seconds') then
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
    round_deadline=case when p_game->>'winner' is null then t+case when p_mode='ranked' then interval '33 seconds' else interval '10 seconds' end else null end
    where id=m.id returning * into m;
   if m.status='finished' then delete from mushiverse_online_v2.battle_active_players where room_id=m.id;end if;
  end if;
 end if;
 return jsonb_build_object('ok',true,'match',mushiverse_online_v2.internal_match(m),'server_now',clock_timestamp(),
  'round_starts_at',case when p_mode='ranked' and m.status='playing' then m.round_deadline-interval '30 seconds' end);
end$$;
commit;
