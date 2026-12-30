-- REVIEW-ONLY candidate. Apply only after the prior pilot is OFF and all active matches end.
-- Ready handshake is private-pilot-only. No legacy, wallet, reward, rank, or existing room writes.
begin;
set local lock_timeout='3s';
set local statement_timeout='2min';
do $$begin
 if to_regclass('mushiverse_online_pilot.ready_checks') is not null
 or not exists(select 1 from mushiverse_online_pilot.config where id=1 and not enabled)
 or exists(select 1 from mushiverse_online_pilot.allowlist where active)
 or not exists(select 1 from mushiverse_online_v2.battle_system_config where id=1 and not private_enabled and not combat_enabled and not passphrase_enabled and not ranked_enabled)
 or exists(select 1 from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing'))
 or exists(select 1 from mushiverse_online_v2.battle_active_players)
 or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join (values ('anon'),('authenticated'),('service_role')) rr(role) where n.nspname='public' and p.proname in('online_pilot_lobby_v1','online_pilot_combat_v1','battle_private_lobby_v2','battle_private_combat_v2') and has_function_privilege(rr.role,p.oid,'EXECUTE'))
 then raise exception 'READY_PREFLIGHT pilot must be OFF, idle, and denied';end if;
end$$;
create table mushiverse_online_pilot.ready_checks(
 match_id uuid primary key references mushiverse_online_v2.battle_rooms(id) on delete cascade,
 a_ready boolean not null default false,
 b_ready boolean not null default false,
 starts_at timestamptz,
 round_starts_at timestamptz,
 check ((a_ready and b_ready) = (starts_at is not null))
);
alter table mushiverse_online_pilot.ready_checks enable row level security;
revoke all on table mushiverse_online_pilot.ready_checks from public,anon,authenticated,service_role;
create or replace function public.online_pilot_combat_v1(p_uid uuid,p_action text,p_match uuid,p_turn integer default null,p_hand text default null,
 p_special boolean default null,p_revision integer default null,p_game jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r mushiverse_online_v2.battle_rooms%rowtype; ready mushiverse_online_pilot.ready_checks%rowtype; result jsonb; act text:=p_action; t timestamptz; prior_turn int; prior_attempt int; prior_status text; prior_paused uuid;
 denied constant jsonb:='{"ok":false,"reason":"unavailable"}';
 invalid constant jsonb:='{"ok":false,"reason":"invalid"}';
begin
 if p_action is null or p_action not in('status','heartbeat','claim_disconnect','hand','initialize','settle','ready') or
  p_match is null or not mushiverse_online_pilot.consume(p_uid) then return denied;end if;
 if p_action='ready' and (p_turn is not null or p_hand is not null or p_special is not null or p_revision is not null or p_game is not null) then return invalid;end if;
 -- consume holds the shared xact lock; core also holds it. All ready transitions and initialize are serialized.
 select * into r from mushiverse_online_v2.battle_rooms where id=p_match and mode='private' and p_uid in(a,b) for update;
 if not found or r.b is null or not mushiverse_online_pilot.pair_allowed(r.a,r.b) then return denied;end if;
 t:=clock_timestamp();prior_turn:=r.turn;prior_attempt:=r.attempt_no;prior_status:=r.status;prior_paused:=r.paused_for;
 if p_action='hand' and r.status='playing' then
   select * into ready from mushiverse_online_pilot.ready_checks where match_id=r.id;
   if found and ready.round_starts_at is not null and t<ready.round_starts_at then act:='status';end if;
 end if;
 if p_action='ready' then act:='status';end if;
 -- Never allow a stale/old client or forged ready request to initialize early.
 if r.status='ready' and p_action='initialize' then
   select * into ready from mushiverse_online_pilot.ready_checks where match_id=r.id;
   if not found or not ready.a_ready or not ready.b_ready or ready.starts_at is null or t<ready.starts_at then act:='status';end if;
 end if;
 result:=public.battle_private_combat_v2(p_uid,act,p_match,
   case when act=p_action then p_turn else null end,
   case when act=p_action then p_hand else null end,
   case when act=p_action then p_special else null end,
   case when act=p_action then p_revision else null end,
   case when act=p_action then p_game else null end);
 if result->>'ok' is distinct from 'true' then return result;end if;
 -- Core has swept expired/cancelled matches before confirming readiness.
 if result->'match'->>'status'='ready' then
   insert into mushiverse_online_pilot.ready_checks(match_id) values(r.id) on conflict do nothing;
   select * into ready from mushiverse_online_pilot.ready_checks where match_id=r.id for update;
   if p_action='ready' and (case when r.a=p_uid then not ready.a_ready else not ready.b_ready end) then
     update mushiverse_online_pilot.ready_checks set
       a_ready=a_ready or r.a=p_uid,b_ready=b_ready or r.b=p_uid,
       starts_at=case when (a_ready or r.a=p_uid) and (b_ready or r.b=p_uid) then clock_timestamp()+interval '3 seconds' else null end
       where match_id=r.id returning * into ready;
   end if;
   result:=result||jsonb_build_object('server_now',clock_timestamp(),'ready_check',jsonb_build_object('a_ready',ready.a_ready,'b_ready',ready.b_ready,'starts_at',ready.starts_at));
 end if;
 -- The existing core supplies ten seconds. Only genuine initialization, recovered
 -- reconnect, or newly settled non-terminal pilot rounds receive the extra 20 seconds.
 -- These changes are inside the same transaction and never extend a duplicate request.
 if result->'match'->>'status'='playing' and (
   (p_action='initialize' and prior_status='ready') or
   (p_action in('status','heartbeat') and prior_status='playing' and prior_paused is not null
    and result->'match'->>'paused_for' is null and (result->'match'->>'attempt_no')::int=prior_attempt+1)
 ) then
   update mushiverse_online_v2.battle_rooms set round_deadline=round_deadline+interval '20 seconds'
   where id=p_match and status='playing' returning * into r;
   update mushiverse_online_pilot.ready_checks set round_starts_at=r.round_deadline-interval '30 seconds' where match_id=r.id;
   if not found then raise exception 'READY_ROUND_WITHOUT_HANDSHAKE';end if;
   result:=result||jsonb_build_object('match',mushiverse_online_v2.internal_match(r),'server_now',clock_timestamp());
 end if;
 -- Only a newly settled, non-terminal round earns one result-display interval.
 -- Duplicate/late settle retries cannot extend the clock. The next 30 seconds
 -- begin after the three seconds of result display, on the authoritative server.
 if p_action='settle' and result->'match'->>'status'='playing' and
  (result->'match'->>'turn')::int=prior_turn+1 then
   update mushiverse_online_v2.battle_rooms set round_deadline=round_deadline+interval '23 seconds'
   where id=p_match and turn=prior_turn+1 and status='playing' returning * into r;
   update mushiverse_online_pilot.ready_checks set round_starts_at=r.round_deadline-interval '30 seconds'
   where match_id=r.id returning * into ready;
   if not found then raise exception 'READY_ROUND_WITHOUT_HANDSHAKE';end if;
   result:=result||jsonb_build_object('match',mushiverse_online_v2.internal_match(r),'server_now',clock_timestamp());
 end if;
 if result->'match'->>'status'='playing' then
   select * into ready from mushiverse_online_pilot.ready_checks where match_id=p_match;
   if found then result:=result||jsonb_build_object('round_starts_at',ready.round_starts_at);end if;
 end if;
 return result;
end$$;
revoke all on function public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb) from public,anon,authenticated,service_role;
commit;
