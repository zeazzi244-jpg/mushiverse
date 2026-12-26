-- 06 specification, 2026-12-27. ISOLATED CANDIDATE ONLY; never auto migrate.
-- Requires online private + ranked V2 candidates. No wallet/IAP/follow/auth changes.
begin;
create schema mushiverse_social_v2;
revoke all on schema mushiverse_social_v2 from public,anon,authenticated,service_role;
create table mushiverse_social_v2.user_social_profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 friend_code varchar(8) not null unique check(friend_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$'),
 invite_code varchar(8) not null unique check(invite_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$'),
 presence_visibility text not null default 'friends' check(presence_visibility in('friends','hidden')),
 last_active_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp());
create table mushiverse_social_v2.friendships(
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references mushiverse_social_v2.user_social_profiles(user_id) on delete cascade,
 addressee_id uuid not null references mushiverse_social_v2.user_social_profiles(user_id) on delete cascade,
 status text not null check(status in('pending','accepted','rejected')),
 cooldown_until timestamptz,
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
 check(requester_id<>addressee_id));
create unique index social_pair_unique on mushiverse_social_v2.friendships(least(requester_id,addressee_id),greatest(requester_id,addressee_id));
create index social_friend_requester on mushiverse_social_v2.friendships(requester_id,status);
create index social_friend_addressee on mushiverse_social_v2.friendships(addressee_id,status);
create table mushiverse_social_v2.user_blocks(
 blocker_id uuid not null references mushiverse_social_v2.user_social_profiles(user_id) on delete cascade,
 blocked_id uuid not null references mushiverse_social_v2.user_social_profiles(user_id) on delete cascade,
 created_at timestamptz not null default clock_timestamp(),
 primary key(blocker_id,blocked_id),check(blocker_id<>blocked_id));
create index social_blocked on mushiverse_social_v2.user_blocks(blocked_id);
-- Bounded rolling windows (not fixed buckets: no edge-of-window double allowance).
create table mushiverse_social_v2.friend_request_limits(
 user_id uuid primary key references mushiverse_social_v2.user_social_profiles(user_id) on delete cascade,
 request_attempts timestamptz[] not null default '{}' check(cardinality(request_attempts)<=30),
 search_attempts timestamptz[] not null default '{}' check(cardinality(search_attempts)<=30),
 invite_attempts timestamptz[] not null default '{}' check(cardinality(invite_attempts)<=30),
 code_attempts timestamptz[] not null default '{}' check(cardinality(code_attempts)<=30));
create table mushiverse_social_v2.friend_battle_invites(
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null unique references mushiverse_online_v2.battle_rooms(id) on delete cascade,
 sender_id uuid not null references mushiverse_social_v2.user_social_profiles(user_id) on delete cascade,
 receiver_id uuid not null references mushiverse_social_v2.user_social_profiles(user_id) on delete cascade,
 status text not null default 'pending' check(status in('pending','accepted','declined','expired')),
 expires_at timestamptz not null, created_at timestamptz not null default clock_timestamp(),
 rematch_sender_at timestamptz, rematch_receiver_at timestamptz,
 rematch_room_id uuid references mushiverse_online_v2.battle_rooms(id) on delete set null,
 check(sender_id<>receiver_id));
create index social_invites_sender on mushiverse_social_v2.friend_battle_invites(sender_id,status);
create index social_invites_receiver on mushiverse_social_v2.friend_battle_invites(receiver_id,status);
-- This ledger is a reservation/qualification record, NOT a spendable currency.
-- Lifetime uniqueness retained; no FK cascade delete allowing another claim by same ID.
create table mushiverse_social_v2.invite_reward_ledger(
 id uuid primary key default gen_random_uuid(),
 inviter_id uuid not null, invitee_id uuid not null unique,
 reward_month varchar(7) not null check(reward_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 inviter_coins int not null default 50 check(inviter_coins=50),
 invitee_coins int not null default 50 check(invitee_coins=50),
 device_hash text check(device_hash is null or device_hash ~ '^[a-f0-9]{64}$'),
 reward_status text not null default 'pending' check(reward_status in('pending','capped','rejected')),
 qualified_at timestamptz, created_at timestamptz not null default clock_timestamp(),
 check(inviter_id<>invitee_id));
create index social_reward_month ON mushiverse_social_v2.invite_reward_ledger(inviter_id,reward_month,reward_status);
create index social_reward_hash ON mushiverse_social_v2.invite_reward_ledger(device_hash) where device_hash is not null;
-- No client or service-role table access. RLS private tables default deny all rows.
alter table mushiverse_social_v2.user_social_profiles enable row level security;
alter table mushiverse_social_v2.friendships enable row level security;
alter table mushiverse_social_v2.user_blocks enable row level security;
alter table mushiverse_social_v2.friend_request_limits enable row level security;
alter table mushiverse_social_v2.friend_battle_invites enable row level security;
alter table mushiverse_social_v2.invite_reward_ledger enable row level security;
revoke all on all tables in schema mushiverse_social_v2 from public,anon,authenticated,service_role;

-- Safe default even if candidate is manually installed; isolated tests replace only this function.
create function mushiverse_social_v2.enabled() returns boolean language sql stable security invoker set search_path='' as $$select false$$;
-- Payout deliberately has no enable switch or credit implementation in this candidate.
create function mushiverse_social_v2.referral_payout_enabled() returns boolean language sql stable security invoker set search_path='' as $$select false$$;
create function mushiverse_social_v2.eligible(u uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select u is not null and mushiverse_friends.eligible(u)
$$;
create function mushiverse_social_v2.blocked(a uuid,b uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from mushiverse_social_v2.user_blocks where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a))
 or exists(select 1 from mushiverse_friends.blocks where (blocker=a and blocked=b) or (blocker=b and blocked=a))
$$;
create function mushiverse_social_v2.is_friend(a uuid,b uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from mushiverse_social_v2.friendships f where f.status='accepted'
 and ((f.requester_id=a and f.addressee_id=b) or(f.requester_id=b and f.addressee_id=a)))
 and not mushiverse_social_v2.blocked(a,b) and mushiverse_social_v2.eligible(a) and mushiverse_social_v2.eligible(b)
$$;
-- Eight independent uniformly random 5-bit symbols from UUID randomness,
-- excluding the version and variant bytes (byte indexes 6 and 8).
create function mushiverse_social_v2.random_code() returns text language plpgsql volatile security invoker set search_path='' as $$
declare b bytea:=decode(replace(gen_random_uuid()::text,'-',''),'hex');
 alphabet constant text:='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; result text:=''; i int;
begin
 foreach i in array array[0,1,2,3,4,5,7,9] loop result:=result||substr(alphabet,1+get_byte(b,i)%32,1); end loop;
 return result;
end$$;
create function mushiverse_social_v2.ensure_profile(u uuid) returns void language plpgsql security invoker set search_path='' as $$
declare i int;
begin
 if exists(select 1 from mushiverse_social_v2.user_social_profiles where user_id=u) then return; end if;
 for i in 1..10 loop
  begin
   insert into mushiverse_social_v2.user_social_profiles(user_id,friend_code,invite_code)
   values(u,mushiverse_social_v2.random_code(),mushiverse_social_v2.random_code());return;
  exception when unique_violation then
   if exists(select 1 from mushiverse_social_v2.user_social_profiles where user_id=u) then return;end if;
  end;
 end loop;
 raise exception 'CODE_COLLISION';
end$$;
-- Caller serializes with same transaction lock as online V2 admission.
create function mushiverse_social_v2.rate_limit(u uuid,kind text,t timestamptz) returns boolean language plpgsql security invoker set search_path='' as $$
declare a timestamptz[];
begin
 insert into mushiverse_social_v2.friend_request_limits(user_id) values(u) on conflict do nothing;
 select case kind when 'request' then request_attempts when 'search' then search_attempts
    when 'invite' then invite_attempts when 'code' then code_attempts end into a
  from mushiverse_social_v2.friend_request_limits where user_id=u for update;
 select coalesce(array_agg(x),'{}'::timestamptz[]) into a from unnest(a) x where x>t-interval '1 day';
 if cardinality(a)>=30 or (select count(*) from unnest(a) x where x>t-interval '1 minute')>=5 then return false;end if;
 a:=array_append(a,t);
 update mushiverse_social_v2.friend_request_limits set
 request_attempts=case when kind='request' then a else request_attempts end,
 search_attempts=case when kind='search' then a else search_attempts end,
 invite_attempts=case when kind='invite' then a else invite_attempts end,
 code_attempts=case when kind='code' then a else code_attempts end where user_id=u;
 return true;
end$$;
create function mushiverse_social_v2.peer_view(u uuid,p uuid,t timestamptz) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('user_id',s.user_id,'friend_code',s.friend_code,
  'presence',case when s.presence_visibility='friends' and mushiverse_social_v2.is_friend(u,p)
   then case when mushiverse_online_v2.occupied(p,t) then 'in_battle'
    when s.last_active_at>t-interval '90 seconds' then 'online' else 'offline' end else 'offline' end)
 from mushiverse_social_v2.user_social_profiles s where s.user_id=p
$$;
create function mushiverse_social_v2.sweep_invites(t timestamptz) returns void language plpgsql security invoker set search_path='' as $$
begin
 -- Existing isolated online V2 rooms are reserved, never delete historical combat.
 perform mushiverse_online_v2.sweep(t);
 update mushiverse_social_v2.friend_battle_invites i set status='expired'
 where i.status='pending' and (i.expires_at<=t or not exists(
  select 1 from mushiverse_online_v2.battle_rooms r where r.id=i.room_id and r.status='waiting'));
end$$;
create function mushiverse_social_v2.cancel_pair_invites(p_a uuid,p_b uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 -- Cancel all unplayed or active direct rooms for this pair, but preserve terminal history.
 update mushiverse_online_v2.battle_rooms r set status='cancelled',revision=r.revision+1
 from mushiverse_social_v2.friend_battle_invites i where r.id=i.room_id and
 ((i.sender_id=p_a and i.receiver_id=p_b) or(i.sender_id=p_b and i.receiver_id=p_a))
 and i.status in('pending','accepted') and r.status in('waiting','ready','playing');
 delete from mushiverse_online_v2.battle_active_players p using mushiverse_online_v2.battle_rooms r
 where p.room_id=r.id and r.status='cancelled' and exists(select 1 from mushiverse_social_v2.friend_battle_invites i
 where i.room_id=r.id and ((i.sender_id=p_a and i.receiver_id=p_b) or(i.sender_id=p_b and i.receiver_id=p_a)));
 update mushiverse_social_v2.friend_battle_invites i set status='declined'
 where i.status='pending' and ((i.sender_id=p_a and i.receiver_id=p_b) or(i.sender_id=p_b and i.receiver_id=p_a));
end$$;
create function mushiverse_social_v2.overview(u uuid,t timestamptz) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('ok',true,'available',true,'serverNow',t,
 'profile',jsonb_build_object('friend_code',s.friend_code,'invite_code',s.invite_code,'presence_visibility',s.presence_visibility),
 'friends',coalesce((select jsonb_agg(mushiverse_social_v2.peer_view(u,p.peer,t)||jsonb_build_object('id',f.id) order by f.updated_at desc)
  from mushiverse_social_v2.friendships f cross join lateral (select case when f.requester_id=u then f.addressee_id else f.requester_id end peer) p
  where u in(f.requester_id,f.addressee_id) and f.status='accepted' and mushiverse_social_v2.is_friend(u,p.peer)),'[]'::jsonb),
 'incoming',coalesce((select jsonb_agg(mushiverse_social_v2.peer_view(u,f.requester_id,t)||jsonb_build_object('id',f.id) order by f.created_at desc)
 from mushiverse_social_v2.friendships f where f.addressee_id=u and f.status='pending'
 and mushiverse_social_v2.eligible(f.requester_id) and not mushiverse_social_v2.blocked(u,f.requester_id)),'[]'::jsonb),
 'outgoing',coalesce((select jsonb_agg(mushiverse_social_v2.peer_view(u,f.addressee_id,t)||jsonb_build_object('id',f.id) order by f.created_at desc)
 from mushiverse_social_v2.friendships f where f.requester_id=u and f.status='pending'
 and mushiverse_social_v2.eligible(f.addressee_id) and not mushiverse_social_v2.blocked(u,f.addressee_id)),'[]'::jsonb),
 'blocked',coalesce((select jsonb_agg(jsonb_build_object('user_id',b.blocked_id,'friend_code',p.friend_code) order by b.created_at desc)
 from mushiverse_social_v2.user_blocks b join mushiverse_social_v2.user_social_profiles p on p.user_id=b.blocked_id where b.blocker_id=u),'[]'::jsonb),
 'battle_invites',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'sender_id',i.sender_id,'receiver_id',i.receiver_id,
 'expires_at',i.expires_at,'status',i.status,'roomId',i.room_id,'room_id',i.room_id) order by i.created_at desc)
 from mushiverse_social_v2.friend_battle_invites i join mushiverse_online_v2.battle_rooms room on room.id=i.room_id
 where u in(i.sender_id,i.receiver_id) and ((i.status='pending' and i.expires_at>t and room.status='waiting')
 or (i.status='accepted' and room.status in('ready','playing') and room.expires_at>t))
 and mushiverse_social_v2.is_friend(i.sender_id,i.receiver_id)),'[]'::jsonb),
 'referral',jsonb_build_object('applied',exists(select 1 from mushiverse_social_v2.invite_reward_ledger where invitee_id=u),
  'monthly_count',(select count(*) from mushiverse_social_v2.invite_reward_ledger where inviter_id=u and reward_month=to_char(t at time zone 'UTC','YYYY-MM') and reward_status='pending'),
  'monthly_limit',10,'reward_status',(select reward_status from mushiverse_social_v2.invite_reward_ledger where invitee_id=u),
  'qualified',coalesce((select qualified_at is not null from mushiverse_social_v2.invite_reward_ledger where invitee_id=u),false),
  'payout_enabled',false))
 from mushiverse_social_v2.user_social_profiles s where s.user_id=u
$$;
-- Trusted, common entry gate. Every public RPC derives user ID from auth.uid().
-- Return-denied instead of exception so rate-limit decrements are not rolled back.
create function mushiverse_social_v2.run(u uuid,action text,code text default null,peer uuid default null,rid uuid default null,choice text default null,card_id int default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare t timestamptz; f mushiverse_social_v2.friendships%rowtype; i mushiverse_social_v2.friend_battle_invites%rowtype;
 r mushiverse_online_v2.battle_rooms%rowtype; c jsonb; other_card jsonb; month_key text; reward_state text; n integer;
 blocked_error constant jsonb:='{"ok":false,"reason":"UNAVAILABLE"}';
 invalid constant jsonb:='{"ok":false,"reason":"INVALID"}';
begin
 if not mushiverse_social_v2.enabled() then return blocked_error;end if;
 if not mushiverse_social_v2.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 -- Same lock as all existing V2 private, ranked and legacy admission.
 perform pg_advisory_xact_lock(726061,1); t:=clock_timestamp();
 perform mushiverse_social_v2.ensure_profile(u);
 if action='overview' then
  update mushiverse_social_v2.user_social_profiles set last_active_at=t where user_id=u and last_active_at<t-interval '30 seconds';
  perform mushiverse_social_v2.sweep_invites(t);
  return mushiverse_social_v2.overview(u,t);
 elsif action in('search','request') then
  if not mushiverse_social_v2.rate_limit(u,action,t) then return '{"ok":false,"reason":"RATE_LIMITED"}';end if;
  if code is null or code !~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$' then return invalid;end if;
  select user_id into peer from mushiverse_social_v2.user_social_profiles where friend_code=code;
  if peer is null or peer=u or not mushiverse_social_v2.eligible(peer) or mushiverse_social_v2.blocked(u,peer) then
   if action='search' then return '{"ok":true,"user":null}';else return blocked_error;end if;
  end if;
  if action='search' then return jsonb_build_object('ok',true,'user',mushiverse_social_v2.peer_view(u,peer,t));end if;
  select * into f from mushiverse_social_v2.friendships where least(requester_id,addressee_id)=least(u,peer)
   and greatest(requester_id,addressee_id)=greatest(u,peer) for update;
  if found and f.status in('pending','accepted') then return '{"ok":false,"reason":"EXISTS"}';end if;
  if f.cooldown_until>t then return '{"ok":false,"reason":"COOLDOWN"}';end if;
  if (select count(*) from mushiverse_social_v2.friendships where requester_id=u and status='pending')>=30
   or (select count(*) from mushiverse_social_v2.friendships where addressee_id=peer and status='pending')>=100
   or (select count(*) from mushiverse_social_v2.friendships where u in(requester_id,addressee_id) and status='accepted')>=200
   or (select count(*) from mushiverse_social_v2.friendships where peer in(requester_id,addressee_id) and status='accepted')>=200
   then return '{"ok":false,"reason":"LIMIT"}';end if;
  insert into mushiverse_social_v2.friendships(requester_id,addressee_id,status) values(u,peer,'pending')
  on conflict(least(requester_id,addressee_id),greatest(requester_id,addressee_id))
  do update set id=gen_random_uuid(),requester_id=u,addressee_id=peer,status='pending',cooldown_until=null,created_at=t,updated_at=t;
 elsif action='respond' then
  select * into f from mushiverse_social_v2.friendships where id=rid and u in(requester_id,addressee_id) and status='pending' for update;
  if not found then return invalid;end if;
  peer:=case when u=f.requester_id then f.addressee_id else f.requester_id end;
  if choice='cancel' and u=f.requester_id then delete from mushiverse_social_v2.friendships where id=rid;
  elsif choice='reject' and u=f.addressee_id then update mushiverse_social_v2.friendships set status='rejected',cooldown_until=t+interval '24 hours',updated_at=t where id=rid;
  elsif choice='accept' and u=f.addressee_id and mushiverse_social_v2.eligible(peer) and not mushiverse_social_v2.blocked(u,peer) then
   if (select count(*) from mushiverse_social_v2.friendships where u in(requester_id,addressee_id) and status='accepted')>=200
   or (select count(*) from mushiverse_social_v2.friendships where peer in(requester_id,addressee_id) and status='accepted')>=200 then return '{"ok":false,"reason":"LIMIT"}';end if;
   update mushiverse_social_v2.friendships set status='accepted',updated_at=t,cooldown_until=null where id=rid;
  else return invalid;end if;
 elsif action in('remove','block','unblock') then
  if peer is null or peer=u or not exists(select 1 from mushiverse_social_v2.user_social_profiles where user_id=peer) then return invalid;end if;
  if action='unblock' then delete from mushiverse_social_v2.user_blocks where blocker_id=u and blocked_id=peer;
  else
   if action='remove' then
    delete from mushiverse_social_v2.friendships where status='accepted' and
    ((requester_id=u and addressee_id=peer) or(requester_id=peer and addressee_id=u));
    if not found then return invalid;end if;
   else
    -- Only allow blocking a known profile ID; exact ID search is the disclosure boundary.
    insert into mushiverse_social_v2.user_blocks(blocker_id,blocked_id) values(u,peer) on conflict do nothing;
    delete from mushiverse_social_v2.friendships where ((requester_id=u and addressee_id=peer) or(requester_id=peer and addressee_id=u));
   end if;
   perform mushiverse_social_v2.cancel_pair_invites(u,peer);
  end if;
 elsif action='visibility' then
  if choice is null or choice not in('friends','hidden') then return invalid;end if;
  update mushiverse_social_v2.user_social_profiles set presence_visibility=choice,updated_at=t where user_id=u;
 elsif action='code' then
  if not mushiverse_social_v2.rate_limit(u,action,t) then return '{"ok":false,"reason":"RATE_LIMITED"}';end if;
  if code is null or code !~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$' then return invalid;end if;
  if exists(select 1 from mushiverse_social_v2.invite_reward_ledger where invitee_id=u) then return '{"ok":false,"reason":"ALREADY_APPLIED"}';end if;
  select user_id into peer from mushiverse_social_v2.user_social_profiles where invite_code=code;
  if peer is null or peer=u or not mushiverse_social_v2.eligible(peer) or mushiverse_social_v2.blocked(u,peer) then return invalid;end if;
  -- Reject all cycles, not only mutual A<->B. UNION deduplicates prior malformed chains.
  if exists(with recursive ancestors(id) as (select peer union select l.inviter_id from mushiverse_social_v2.invite_reward_ledger l join ancestors a on l.invitee_id=a.id)
    select 1 from ancestors where id=u) then return invalid;end if;
  month_key:=to_char(t at time zone 'UTC','YYYY-MM');
  select count(*) into n from mushiverse_social_v2.invite_reward_ledger where inviter_id=peer and reward_month=month_key and reward_status='pending';
  reward_state:=case when n>=10 then 'capped' else 'pending' end;
  insert into mushiverse_social_v2.invite_reward_ledger(inviter_id,invitee_id,reward_month,reward_status) values(peer,u,month_key,reward_state);
  return jsonb_build_object('ok',true,'reward_status',reward_state,'payout_enabled',false,'qualified',false);
 elsif action='invite' then
  perform mushiverse_social_v2.sweep_invites(t);
  if not exists(select 1 from mushiverse_online_v2.battle_system_config where id=1 and private_enabled and combat_enabled) then return blocked_error;end if;
  if not mushiverse_social_v2.rate_limit(u,'invite',t) then return '{"ok":false,"reason":"RATE_LIMITED"}';end if;
  if peer is null or not mushiverse_social_v2.is_friend(u,peer) then return blocked_error;end if;
  if mushiverse_online_v2.occupied(u,t) or mushiverse_online_v2.occupied(peer,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
  c:=mushiverse_friend_duel.owned(u,card_id);
  if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
  if (select mushiverse_ranked_v2.active_count(t)) >= (select max_active_matches from mushiverse_online_v2.battle_system_config where id=1)
    then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  -- Reserve target in b but NOT b_card. Existing password join requires b IS NULL.
  -- This makes an intercepted code unable to bypass designated receiver.
  for n in 1..10 loop
   begin
    insert into mushiverse_online_v2.battle_rooms(code,a,b,a_card,expires_at,mode)
     values(mushiverse_online_v2.room_code(),u,peer,c,t+interval '60 seconds','private') returning * into r;
    exit;
   exception when unique_violation then null;end;
  end loop;
  if r.id is null then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
  insert into mushiverse_social_v2.friend_battle_invites(room_id,sender_id,receiver_id,expires_at)
   values(r.id,u,peer,t+interval '60 seconds') returning * into i;
  return jsonb_build_object('ok',true,'roomId',r.id,'inviteId',i.id,'status','pending','expires_at',i.expires_at);
 elsif action='rematch' then
  perform mushiverse_social_v2.sweep_invites(t);
  if not exists(select 1 from mushiverse_online_v2.battle_system_config where id=1 and private_enabled and combat_enabled) then return blocked_error;end if;
  select * into i from mushiverse_social_v2.friend_battle_invites where room_id=rid and u in(sender_id,receiver_id) and status='accepted' for update;
  if not found or not mushiverse_social_v2.is_friend(i.sender_id,i.receiver_id) then return blocked_error;end if;
  if i.rematch_room_id is not null then
   if exists(select 1 from mushiverse_online_v2.battle_rooms where id=i.rematch_room_id and status in('ready','playing') and expires_at>t)
    then return jsonb_build_object('ok',true,'status','accepted','roomId',i.rematch_room_id);end if;
   return blocked_error;
  end if;
  select * into r from mushiverse_online_v2.battle_rooms where id=rid and mode='private' and status='finished' and
   disconnect_winner is null and game->>'winner' is not null for update;
  if not found or not exists(select 1 from mushiverse_online_v2.battle_round_results where match_id=rid and
    created_at>t-interval '15 seconds' and (hp_a_after=0 or hp_b_after=0)) then return blocked_error;end if;
  if mushiverse_online_v2.occupied(i.sender_id,t) or mushiverse_online_v2.occupied(i.receiver_id,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
  update mushiverse_social_v2.friend_battle_invites set
   rematch_sender_at=case when u=i.sender_id then coalesce(rematch_sender_at,t) else rematch_sender_at end,
   rematch_receiver_at=case when u=i.receiver_id then coalesce(rematch_receiver_at,t) else rematch_receiver_at end
   where id=i.id returning * into i;
  if i.rematch_sender_at is null or i.rematch_receiver_at is null then return jsonb_build_object('ok',true,'status','pending','roomId',null);end if;
  if least(i.rematch_sender_at,i.rematch_receiver_at)<=t-interval '15 seconds' then return blocked_error;end if;
  c:=mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int);
  other_card:=mushiverse_friend_duel.owned(r.b,(r.b_card->>'card_id')::int);
  if c is null or other_card is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
  if (select mushiverse_ranked_v2.active_count(t)) >= (select max_active_matches from mushiverse_online_v2.battle_system_config where id=1)
   then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  insert into mushiverse_online_v2.battle_rooms(code,a,b,a_card,b_card,status,expires_at,mode)
   values(mushiverse_online_v2.room_code(),r.a,r.b,c,other_card,'ready',t+interval '15 minutes','private') returning * into r;
  insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(r.a,r.id),(r.b,r.id);
  update mushiverse_social_v2.friend_battle_invites set rematch_room_id=r.id where id=i.id;
  insert into mushiverse_social_v2.friend_battle_invites(room_id,sender_id,receiver_id,status,expires_at)
   values(r.id,r.a,r.b,'accepted',t+interval '60 seconds');
  return jsonb_build_object('ok',true,'status','accepted','roomId',r.id);
 elsif action='battle_respond' then
  perform mushiverse_social_v2.sweep_invites(t);
  select * into i from mushiverse_social_v2.friend_battle_invites where id=rid and u in(sender_id,receiver_id) for update;
  if not found or i.status<>'pending' or i.expires_at<=t then return blocked_error;end if;
  select * into r from mushiverse_online_v2.battle_rooms where id=i.room_id and status='waiting' and mode='private' for update;
  if not found then return blocked_error;end if;
  if (choice='decline' and u=i.receiver_id) or (choice='cancel' and u=i.sender_id) then
   update mushiverse_social_v2.friend_battle_invites set status='declined' where id=rid;
   update mushiverse_online_v2.battle_rooms set status='cancelled',revision=revision+1 where id=r.id;
   delete from mushiverse_online_v2.battle_active_players where room_id=r.id;
   return jsonb_build_object('ok',true,'roomId',r.id,'inviteId',rid,'status','declined');
  end if;
  if choice is distinct from 'accept' or u<>i.receiver_id or r.a<>i.sender_id or r.b is distinct from i.receiver_id or r.b_card is not null or not mushiverse_social_v2.is_friend(i.sender_id,i.receiver_id) then return blocked_error;end if;
  if not exists(select 1 from mushiverse_online_v2.battle_system_config where id=1 and private_enabled and combat_enabled) then return blocked_error;end if;
  if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
  if not exists(select 1 from mushiverse_online_v2.battle_active_players where user_id=i.sender_id and room_id=r.id) then return blocked_error;end if;
  c:=mushiverse_friend_duel.owned(u,card_id);
  other_card:=mushiverse_friend_duel.owned(i.sender_id,(r.a_card->>'card_id')::int);
  if c is null or other_card is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
  update mushiverse_online_v2.battle_rooms set b_card=c,a_card=other_card,status='ready',expires_at=t+interval '15 minutes'
   where id=r.id returning * into r;
  insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
  update mushiverse_social_v2.friend_battle_invites set status='accepted' where id=rid;
  return jsonb_build_object('ok',true,'roomId',r.id,'inviteId',rid,'status','accepted','room',mushiverse_online_v2.view_room(r,u,t)->'room');
 else return invalid;end if;
 return mushiverse_social_v2.overview(u,t);
end$$;
-- Existing isolated V2 view only: reserved friend room code is never sent to either side.
-- Normal code rooms retain original behavior; b IS NULL already excludes friend rooms from join.
create or replace function mushiverse_online_v2.view_room(r mushiverse_online_v2.battle_rooms,u uuid,t timestamptz) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('ok',true,'room',jsonb_build_object('id',r.id,'status',r.status,
  'code',case when u=r.a and r.status='waiting' and r.b is null then r.code else null end,
  'mode','private','expiresAt',r.expires_at,'yourCard',case when u=r.a then r.a_card else r.b_card end,
  'opponentReady',r.b_card is not null,'friendInvite',exists(select 1 from mushiverse_social_v2.friend_battle_invites i where i.room_id=r.id)),'serverNow',t)
 where u in(r.a,r.b)
$$;
-- No server-authoritative first CPU/tutorial event exists in the current schema.
-- Deliberate fail-closed hook, never accept completion or device hashing from browser.
create function mushiverse_social_v2.trusted_completion(u uuid) returns boolean language sql stable security invoker set search_path='' as $$select false$$;
create function public.qualify_invite_reward(p_invitee_id uuid,p_device_hash text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t timestamptz; rowdata mushiverse_social_v2.invite_reward_ledger%rowtype;
begin
 if not mushiverse_social_v2.enabled() or p_invitee_id is null or not mushiverse_social_v2.eligible(p_invitee_id)
  or not mushiverse_social_v2.trusted_completion(p_invitee_id) then return '{"ok":false,"reason":"NO_TRUSTED_COMPLETION"}';end if;
 if p_device_hash is null or p_device_hash !~ '^[a-f0-9]{64}$' then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();
 select * into rowdata from mushiverse_social_v2.invite_reward_ledger where invitee_id=p_invitee_id for update;
 if not found then return '{"ok":false,"reason":"INVALID"}';end if;
 if rowdata.qualified_at is not null then return jsonb_build_object('ok',true,'reward_status',rowdata.reward_status,'qualified',true,'payout_enabled',false);end if;
 -- Different accounts may share a device. Hold for review, never automatically grant.
 if exists(select 1 from mushiverse_social_v2.invite_reward_ledger where device_hash=p_device_hash and invitee_id<>p_invitee_id) then
  return '{"ok":false,"reason":"REVIEW_REQUIRED","payout_enabled":false}';end if;
 update mushiverse_social_v2.invite_reward_ledger set qualified_at=t,device_hash=p_device_hash where id=rowdata.id;
 return jsonb_build_object('ok',true,'reward_status',rowdata.reward_status,'qualified',true,'payout_enabled',false);
end$$;
revoke all on function public.qualify_invite_reward(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.qualify_invite_reward(uuid,text) to service_role;
-- Public API wrappers: no user ID parameter, no direct table grants.  Fully qualified references
-- and empty search_path prevent pg_temp/public object substitution.
create function public.get_social_overview() returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'overview')$$;
create function public.search_user_by_friend_code(p_code text) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'search',code=>p_code)$$;
create function public.send_friend_request(p_target_code text) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'request',code=>p_target_code)$$;
create function public.respond_friend_request(p_id uuid,p_action text) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'respond',rid=>p_id,choice=>p_action)$$;
create function public.remove_friend(p_friend_id uuid) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'remove',peer=>p_friend_id)$$;
create function public.block_user(p_target_id uuid) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'block',peer=>p_target_id)$$;
create function public.unblock_user(p_target_id uuid) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'unblock',peer=>p_target_id)$$;
create function public.update_presence_visibility(p_visibility text) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'visibility',choice=>p_visibility)$$;
create function public.invite_friend_to_battle(p_friend_id uuid,p_card_id int) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'invite',peer=>p_friend_id,card_id=>p_card_id)$$;
create function public.respond_battle_invite(p_invite_id uuid,p_action text,p_card_id int default null) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'battle_respond',rid=>p_invite_id,choice=>p_action,card_id=>p_card_id)$$;
create function public.request_friend_rematch(p_previous uuid) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'rematch',rid=>p_previous)$$;
create function public.submit_invite_code(p_invite_code text) returns jsonb language sql security definer set search_path='' as $$select mushiverse_social_v2.run(auth.uid(),'code',code=>p_invite_code)$$;
revoke all on all functions in schema mushiverse_social_v2 from public,anon,authenticated,service_role;
revoke all on function public.get_social_overview(),public.search_user_by_friend_code(text),public.send_friend_request(text),public.respond_friend_request(uuid,text),
 public.remove_friend(uuid),public.block_user(uuid),public.unblock_user(uuid),public.update_presence_visibility(text),
 public.invite_friend_to_battle(uuid,int),public.respond_battle_invite(uuid,text,int),public.request_friend_rematch(uuid),public.submit_invite_code(text)
 from public,anon,authenticated,service_role;
grant execute on function public.get_social_overview(),public.search_user_by_friend_code(text),public.send_friend_request(text),public.respond_friend_request(uuid,text),
 public.remove_friend(uuid),public.block_user(uuid),public.unblock_user(uuid),public.update_presence_visibility(text),
 public.invite_friend_to_battle(uuid,int),public.respond_battle_invite(uuid,text,int),public.request_friend_rematch(uuid),public.submit_invite_code(text) to authenticated;
commit;
