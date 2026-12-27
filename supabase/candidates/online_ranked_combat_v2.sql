-- V2 ranked-combat integration candidate only. Apply after private phase2 and ranked foundation.
-- The core body below is exactly private phase2 (93eea4c) with mode/gate checks.
-- Room IDs for ranked combat equal the already reserved ranked match ID; no private code route.
begin;
alter table mushiverse_online_v2.battle_rooms add column mode text not null default 'private' check(mode in('private','ranked'));
alter table mushiverse_ranked_v2.config add column combat_enabled boolean not null default false;
-- A ranked match has one rank reservation record and one combat room with the same ID.
-- Count it only once across caps. Keep existing private/friend/legacy capacity.
create or replace function mushiverse_ranked_v2.active_count(t timestamptz) returns bigint
 language sql stable security invoker set search_path='' as $$
 select (select count(*) from mushiverse_online_v2.battle_rooms where mode='private' and status in('waiting','ready','playing') and expires_at>t)
 +(select count(*) from mushiverse_friend_duel.matches m where m.phase='init' or(m.phase='invited' and m.deadline>t)
 or(m.phase='playing' and(m.deadline>t or(m.a_hand is not null and m.b_hand is not null))))
 +(select count(*) from public.pvp_matches where status in('waiting','ready','playing') and expires_at>t)
 +(select count(*) from mushiverse_ranked_v2.matches where status='playing' or(status='reserved' and reservation_end>t)) $$;
create function mushiverse_ranked_v2.assert_shared_capacity(t timestamptz) returns void
 language plpgsql security invoker set search_path='' as $$
 declare cap int;
 begin
 select max_active_matches into cap from mushiverse_online_v2.battle_system_config where id=1;
 if cap is null or mushiverse_ranked_v2.active_count(t)>=cap then raise exception 'SERVICE_BUSY';end if;
 end $$;
create or replace function mushiverse_ranked_v2.guard_room_capacity() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin perform pg_advisory_xact_lock(726061,1);
 -- Rank room was already accounted for at reservation; private additions must respect global cap.
 if new.mode='private' and new.status in('waiting','ready','playing') then
 perform mushiverse_ranked_v2.assert_shared_capacity(clock_timestamp());end if;
 return new;end $$;
create or replace function mushiverse_ranked_v2.guard_friend() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare t timestamptz; adding boolean:=true;
 begin perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();
 if new.phase in('invited','init','playing') then
 if mushiverse_ranked_v2.reserved(new.a,t) or mushiverse_ranked_v2.reserved(new.b,t)
 then raise exception 'ALREADY_IN_BATTLE';end if;
 if tg_op='UPDATE' then
 adding:=not(old.phase='init' or(old.phase='invited' and old.deadline>t)
 or(old.phase='playing' and(old.deadline>t or(old.a_hand is not null and old.b_hand is not null))));
 end if;
 if adding then perform mushiverse_ranked_v2.assert_shared_capacity(t);end if;
 end if;return new;end $$;
create or replace function mushiverse_ranked_v2.guard_legacy() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare t timestamptz;adding boolean:=true;
 begin perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();
 if new.status in('waiting','ready','playing') then
 if mushiverse_ranked_v2.reserved(new.player_one,t) or mushiverse_ranked_v2.reserved(new.player_two,t)
 then raise exception 'ALREADY_IN_BATTLE';end if;
 if tg_op='UPDATE' then adding:=not(old.status in('waiting','ready','playing') and old.expires_at>t);end if;
 if adding then perform mushiverse_ranked_v2.assert_shared_capacity(t);end if;
 end if;return new;end $$;
-- Common core carries all trusted phase2 deadline/CAS/pick secrecy/recovery semantics.
create function mushiverse_online_v2.combat_core_v2(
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

-- Terminal synchronization is owner-only through the existing server transaction.
-- Neither authenticated nor service_role has raw table write privileges. No public terminal RPC.
create function mushiverse_ranked_v2.sync_combat() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare m mushiverse_ranked_v2.matches%rowtype;result jsonb;ha int;hb int;winner uuid;reason text;
 begin
 if new.mode<>'ranked' or new.status=old.status then return new;end if;
 perform pg_advisory_xact_lock(726061,1);
 select * into m from mushiverse_ranked_v2.matches where id=new.id for update;
 if not found or new.a<>m.a or new.b<>m.b or new.a_card is distinct from m.a_card or new.b_card is distinct from m.b_card
 then raise exception 'RANKED_IDENTITY_MISMATCH';end if;
 if new.status='playing' and old.status='ready' then
 if m.status<>'reserved' or m.reservation_end<=clock_timestamp() or
 (select count(*) from mushiverse_ranked_v2.reservations where match_id=m.id and state='paired' and user_id in(m.a,m.b))<>2
 then raise exception 'RANKED_RESERVATION_INVALID';end if;
 update mushiverse_ranked_v2.matches set status='playing',started_at=clock_timestamp() where id=m.id;
 update mushiverse_ranked_v2.reservations set state='playing',lease_until=null where match_id=m.id;
 elsif new.status='finished' then
 if m.status<>'playing' or old.status<>'playing' then raise exception 'RANKED_TERMINAL_INVALID';end if;
 ha:=(new.game->'player'->0->>'hp')::int;hb:=(new.game->'cpu'->0->>'hp')::int;
 if new.disconnect_winner is not null then
 if old.paused_for is null or old.reconnect_deadline is null or old.reconnect_deadline>clock_timestamp()
 or new.disconnect_winner=old.paused_for or new.game is distinct from old.game or new.game->>'winner' is not null
 then raise exception 'RANKED_DISCONNECT_PROOF_INVALID';end if;
 winner:=new.disconnect_winner;reason:='disconnect';
 else
 winner:=case when new.game->>'winner'='player' then new.a when new.game->>'winner'='cpu' then new.b else null end;
 reason:='ko';
 if winner is null or new.turn<>old.turn+1 or new.attempt_no<>old.attempt_no+1
 or not exists(select 1 from mushiverse_online_v2.battle_round_results r where r.match_id=new.id and r.round_no=old.attempt_no
 and r.hp_a_after=ha and r.hp_b_after=hb and r.event=new.game->'history'->(-1))
 then raise exception 'RANKED_ROUND_PROOF_INVALID';end if;
 end if;
 result:=mushiverse_ranked_v2.accept_terminal(new.id,winner,reason,ha,hb);
 if result->>'ok' is distinct from 'true' then raise exception 'RANKED_RATING_REJECTED';end if;
 elsif new.status in('expired','cancelled') then
 if m.status='finished' then raise exception 'RANKED_TERMINAL_IMMUTABLE';end if;
 update mushiverse_ranked_v2.matches set status='cancelled' where id=m.id;
 delete from mushiverse_ranked_v2.reservations where match_id=m.id;
 end if;
 return new;
 end $$;
create trigger ranked_sync_terminal after update of status on mushiverse_online_v2.battle_rooms
 for each row when(new.mode='ranked' and old.status is distinct from new.status) execute function mushiverse_ranked_v2.sync_combat();
-- Sweep actual combat deadlines before rank reservation lease cleanup, releasing expired matches.
create or replace function mushiverse_ranked_v2.sweep(t timestamptz) returns void
 language plpgsql security invoker set search_path='' as $$
 begin
 perform mushiverse_online_v2.sweep(t);
 update mushiverse_ranked_v2.matches set status='cancelled' where status='reserved' and reservation_end<=t;
 delete from mushiverse_ranked_v2.reservations r where
 (r.state='queued' and(r.lease_until<=t or r.season<>mushiverse_ranked_v2.season_of(t) or not mushiverse_friends.eligible(r.user_id)))
 or(r.state='paired' and exists(select 1 from mushiverse_ranked_v2.matches m where m.id=r.match_id and m.status='cancelled'));
 end $$;
-- Existing private public service endpoint remains same signature, private mode only.
create or replace function public.battle_private_combat_v2(
 p_uid uuid,p_action text,p_match uuid,p_turn int default null,p_hand text default null,
 p_special boolean default null,p_revision int default null,p_game jsonb default null)
returns jsonb language sql security definer set search_path='' as $$
 select mushiverse_online_v2.combat_core_v2('private',p_uid,p_action,p_match,p_turn,p_hand,p_special,p_revision,p_game) $$;
create function public.battle_ranked_combat_v2(
 p_uid uuid,p_action text,p_match uuid,p_turn int default null,p_hand text default null,
 p_special boolean default null,p_revision int default null,p_game jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
 declare m mushiverse_ranked_v2.matches%rowtype;r mushiverse_online_v2.battle_rooms%rowtype;
 c1 jsonb;c2 jsonb;t timestamptz;
 denied constant jsonb:='{"ok":false,"reason":"unavailable"}';
 begin
 if p_uid is null or p_match is null or p_action is null or p_action not in('status','heartbeat','claim_disconnect','hand','initialize','settle')
 or not mushiverse_friends.eligible(p_uid) then return denied;end if;
 perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled and combat_enabled) then return denied;end if;
 perform mushiverse_ranked_v2.sweep(t);
 select * into m from mushiverse_ranked_v2.matches where id=p_match and p_uid in(a,b) for update;
 if not found then return denied;end if;
 if m.status='cancelled' then return denied;end if;
 select * into r from mushiverse_online_v2.battle_rooms where id=p_match;
 if not found then
 if m.status<>'reserved' or m.reservation_end<=t or
 (select count(*) from mushiverse_ranked_v2.reservations where match_id=m.id and state='paired' and user_id in(m.a,m.b))<>2
 then return denied;end if;
 c1:=mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int);
 c2:=mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int);
 if c1 is null or c2 is null or not mushiverse_friends.eligible(m.a) or not mushiverse_friends.eligible(m.b)
 or exists(select 1 from mushiverse_friends.blocks b where(b.blocker=m.a and b.blocked=m.b) or(b.blocker=m.b and b.blocked=m.a)) then
 update mushiverse_ranked_v2.matches set status='cancelled' where id=m.id;
 delete from mushiverse_ranked_v2.reservations where match_id=m.id;return denied;end if;
 update mushiverse_ranked_v2.matches set a_card=c1,b_card=c2 where id=m.id;
 -- Code is never visible or joinable: ready ranked rooms are not private waiting rooms and
 -- rank users do not appear in the private active-player table.
 insert into mushiverse_online_v2.battle_rooms(id,mode,code,a,b,a_card,b_card,status,expires_at)
 values(m.id,'ranked',mushiverse_online_v2.room_code(),m.a,m.b,c1,c2,'ready',m.reservation_end);
 elsif r.mode<>'ranked' or r.a<>m.a or r.b<>m.b or r.a_card is distinct from m.a_card or r.b_card is distinct from m.b_card
 then return denied;
 end if;
 return mushiverse_online_v2.combat_core_v2('ranked',p_uid,p_action,p_match,p_turn,p_hand,p_special,p_revision,p_game);
 end $$;
revoke all on function mushiverse_online_v2.combat_core_v2(text,uuid,text,uuid,int,text,boolean,int,jsonb) from public,anon,authenticated,service_role;
revoke all on function mushiverse_ranked_v2.assert_shared_capacity(timestamptz),mushiverse_ranked_v2.sync_combat() from public,anon,authenticated,service_role;
revoke all on function public.battle_private_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb),
 public.battle_ranked_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb) from public,anon,authenticated;
grant execute on function public.battle_private_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb),
 public.battle_ranked_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb) to service_role;
-- Re-enter a new free ranked queue with the verified card used in a completed own match.
-- Mutual requeue may match the same opponent, but it never reserves the opponent or bypasses
-- rating window, block, capacity, ownership, or daily pair limit.
create function public.ranked_rematch_v2(p_previous uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();m mushiverse_ranked_v2.matches%rowtype;c int;
begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled and combat_enabled)
 then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 select * into m from mushiverse_ranked_v2.matches where id=p_previous and u in(a,b) and status='finished' and rating_applied;
 if not found then return '{"ok":false,"reason":"MATCH_UNAVAILABLE"}';end if;
 c:=((case when m.a=u then m.a_card else m.b_card end)->>'card_id')::int;
 return public.ranked_lobby_v2('enqueue',c);
end $$;
revoke all on function public.ranked_rematch_v2(uuid) from public,anon,authenticated,service_role;
grant execute on function public.ranked_rematch_v2(uuid) to authenticated;
commit;
