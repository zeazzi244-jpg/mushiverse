-- REVIEW ONLY. Do not apply or activate without separately scoped approval.
-- Requires exact OFF foundation deployed. No existing table writes or grants.
begin;
set local lock_timeout='3s';
set local statement_timeout='2min';
do $$begin
 if to_regnamespace('mushiverse_online_pilot') is not null or
    to_regprocedure('public.online_pilot_lobby_v1(text,integer,text)') is not null or
    to_regprocedure('public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb)') is not null then
   raise exception 'PILOT_PREFLIGHT existing pilot';
 end if;
 if not exists(select 1 from mushiverse_online_v2.battle_system_config where id=1 and not private_enabled and not combat_enabled and not passphrase_enabled)
 or exists(select 1 from mushiverse_ranked_v2.config where enabled or combat_enabled)
 or mushiverse_social_v2.enabled() or mushiverse_social_v2.referral_payout_enabled()
 or exists(select 1 from mushiverse_online_v2.battle_rooms) then raise exception 'PILOT_PREFLIGHT foundation must be empty and off';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join (values ('anon'),('authenticated'),('service_role')) roles(role)
   where n.nspname='public' and p.proname in ('battle_private_lobby_v2','battle_private_combat_v2','ranked_lobby_v2','battle_ranked_combat_v2','ranked_read_v2','ranked_visibility_v2','ranked_rematch_v2','mutual_friends_v1','friend_duel_v1','get_social_overview','search_user_by_friend_code','send_friend_request','respond_friend_request','remove_friend','block_user','unblock_user','update_presence_visibility','invite_friend_to_battle','respond_battle_invite','request_friend_rematch','submit_invite_code','qualify_invite_reward')
   and has_function_privilege(roles.role,p.oid,'EXECUTE')) then raise exception 'PILOT_PREFLIGHT legacy caller grant'; end if;
end$$;
create schema mushiverse_online_pilot;
revoke all on schema mushiverse_online_pilot from public,anon,authenticated,service_role;
create table mushiverse_online_pilot.config(id integer primary key check(id=1),enabled boolean not null default false,expires_at timestamptz);
insert into mushiverse_online_pilot.config(id) values(1);
-- Exactly one owner slot and at most three explicitly approved test slots, all expiring.
create table mushiverse_online_pilot.allowlist(
 slot integer primary key check(slot between 1 and 4),
 uid uuid unique not null references auth.users(id) on delete cascade,
 expires_at timestamptz not null,
 active boolean not null default false
);
create table mushiverse_online_pilot.budget(
 uid uuid primary key references mushiverse_online_pilot.allowlist(uid) on delete cascade,
 minute_at timestamptz not null, minute_calls integer not null check(minute_calls between 1 and 180),
 day_at timestamptz not null, day_calls integer not null check(day_calls between 1 and 5000)
);
alter table mushiverse_online_pilot.config enable row level security;
alter table mushiverse_online_pilot.allowlist enable row level security;
alter table mushiverse_online_pilot.budget enable row level security;
create function mushiverse_online_pilot.admitted(u uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from mushiverse_online_pilot.config c join mushiverse_online_pilot.allowlist a on a.uid=u
 where c.id=1 and c.enabled and c.expires_at>now() and a.active and a.expires_at>now()
 and mushiverse_friends.eligible(u))
$$;
create function mushiverse_online_pilot.pair_allowed(a uuid,b uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select a<>b and mushiverse_online_pilot.admitted(a) and mushiverse_online_pilot.admitted(b)
 and exists(select 1 from mushiverse_online_pilot.allowlist l where l.slot=1 and l.uid in(a,b))
 and not exists(select 1 from mushiverse_friends.blocks x where (x.blocker=a and x.blocked=b) or (x.blocker=b and x.blocked=a))
 and not exists(select 1 from mushiverse_social_v2.user_blocks x where (x.blocker_id=a and x.blocked_id=b) or (x.blocker_id=b and x.blocked_id=a))
$$;
create function mushiverse_online_pilot.consume(u uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare t timestamptz:=clock_timestamp(); b mushiverse_online_pilot.budget%rowtype;
begin
 if not mushiverse_online_pilot.admitted(u) then return false;end if;
 -- All pilot admission and underlying room/combat share this transaction lock.
 perform pg_advisory_xact_lock(726061,1);
 if not mushiverse_online_pilot.admitted(u) then return false;end if;
 select * into b from mushiverse_online_pilot.budget where uid=u for update;
 if not found then insert into mushiverse_online_pilot.budget values(u,t,1,t,1);return true;end if;
 if b.minute_at<=t-interval '1 minute' then b.minute_at:=t;b.minute_calls:=0;end if;
 if b.day_at<=t-interval '24 hours' then b.day_at:=t;b.day_calls:=0;end if;
 if b.minute_calls>=180 or b.day_calls>=5000 then return false;end if;
 update mushiverse_online_pilot.budget set minute_at=b.minute_at,minute_calls=b.minute_calls+1,day_at=b.day_at,day_calls=b.day_calls+1 where uid=u;
 return true;
end$$;
-- Authenticated scoped entry only. Never grants old direct RPCs.
create function public.online_pilot_lobby_v1(p_action text,p_card integer default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r mushiverse_online_v2.battle_rooms%rowtype; other uuid;
 denied constant jsonb:='{"ok":false,"reason":"UNAVAILABLE"}';
begin
 if p_action is null or p_action not in('capabilities','cards','state','create','join','cancel') or
   (p_code is not null and length(p_code)>67) or not mushiverse_online_pilot.consume(u) then return denied;end if;
 if p_action='capabilities' then
  if p_card is not null or p_code is not null then return denied;end if;
  return public.battle_private_lobby_v2(p_action,p_card,p_code)||jsonb_build_object('pilot',true);
 end if;
 if p_action in('state','cancel') then
  select m.* into r from mushiverse_online_v2.battle_active_players p join mushiverse_online_v2.battle_rooms m on m.id=p.room_id where p.user_id=u;
  if found and (r.mode<>'private' or (r.b is not null and not mushiverse_online_pilot.pair_allowed(r.a,r.b))) then return denied;end if;
 elsif p_action='join' then
  select m.* into r from mushiverse_online_v2.battle_rooms m
   where m.mode='private' and m.status='waiting' and m.b is null and m.expires_at>clock_timestamp()
    and ((m.passphrase_key is null and m.code=p_code) or (p_code~'^v3:[0-9a-f]{64}$' and m.passphrase_key=mushiverse_online_v2.passphrase_key(p_code)));
  if found and not mushiverse_online_pilot.pair_allowed(r.a,u) then return '{"ok":false,"reason":"ROOM_UNAVAILABLE"}';end if;
 elsif p_action='create' then
  -- At most two concurrent private rooms for the whole pilot.
  if (select count(*) from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing') and expires_at>clock_timestamp())>=2 then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
 end if;
 return public.battle_private_lobby_v2(p_action,p_card,p_code);
end$$;
-- Trusted edge only. Client cannot pass an arbitrary uid/game directly to SQL.
create function public.online_pilot_combat_v1(p_uid uuid,p_action text,p_match uuid,p_turn integer default null,p_hand text default null,
 p_special boolean default null,p_revision integer default null,p_game jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r mushiverse_online_v2.battle_rooms%rowtype;
 denied constant jsonb:='{"ok":false,"reason":"unavailable"}';
begin
 if p_action is null or p_action not in('status','heartbeat','claim_disconnect','hand','initialize','settle') or
  p_match is null or not mushiverse_online_pilot.consume(p_uid) then return denied;end if;
 select * into r from mushiverse_online_v2.battle_rooms where id=p_match and mode='private' and p_uid in(a,b);
 if not found or r.b is null or not mushiverse_online_pilot.pair_allowed(r.a,r.b) then return denied;end if;
 return public.battle_private_combat_v2(p_uid,p_action,p_match,p_turn,p_hand,p_special,p_revision,p_game);
end$$;
revoke all on all tables in schema mushiverse_online_pilot from public,anon,authenticated,service_role;
revoke all on all functions in schema mushiverse_online_pilot from public,anon,authenticated,service_role;
revoke all on function public.online_pilot_lobby_v1(text,integer,text),public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb) from public,anon,authenticated,service_role;
commit;
