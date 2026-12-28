-- REVIEW-ONLY candidate; do not apply without explicit production DDL approval.
-- Source: integrated 8c7b0e8f1ecf3fa9b5cf847707a4c9b3c21cb55d. One transaction.
-- No bootstrap, auth replacement, fixture seed, grants to callers, old PVP tables,
-- existing asset/wallet/follow/referral modification, Edge deploy or feature activation.
begin;
set local lock_timeout='3s';
set local statement_timeout='2min';
do $preflight$
declare schema_name text; role_name text; r record;
begin
 foreach schema_name in array array['mushiverse_friends','mushiverse_friend_duel','mushiverse_online_v2','mushiverse_ranked_v2','mushiverse_social_v2'] loop
  if pg_catalog.to_regnamespace(schema_name) is not null then
   raise exception 'ONLINE_OFF_PREFLIGHT existing candidate schema: %',schema_name;
  end if;
 end loop;
 foreach role_name in array array['anon','authenticated','service_role'] loop
  if not exists(select 1 from pg_catalog.pg_roles where rolname=role_name) then raise exception 'ONLINE_OFF_PREFLIGHT required Supabase role missing';end if;
 end loop;
 if pg_catalog.to_regprocedure('auth.uid()') is null or pg_catalog.to_regprocedure('auth.jwt()') is null then raise exception 'ONLINE_OFF_PREFLIGHT missing platform auth helpers';end if;
 if pg_catalog.to_regclass('public.pvp_matches') is not null or pg_catalog.to_regclass('public.pvp_rounds') is not null then raise exception 'ONLINE_OFF_PREFLIGHT legacy PVP exists; review migration separately';end if;
 if exists(select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname=any(array['mutual_friends_v1','friend_duel_v1','battle_private_lobby_v2','battle_private_combat_v2','battle_ranked_combat_v2','ranked_lobby_v2','ranked_read_v2','ranked_rematch_v2','ranked_visibility_v2','get_social_overview','search_user_by_friend_code','send_friend_request','respond_friend_request','remove_friend','block_user','unblock_user','update_presence_visibility','invite_friend_to_battle','respond_battle_invite','request_friend_rematch','submit_invite_code','qualify_invite_reward','pvp_join_random_v1','pvp_join_friend_v1','pvp_create_friend_v1','pvp_submit_move_v1','pvp_status_v1'])) then raise exception 'ONLINE_OFF_PREFLIGHT candidate/legacy public RPC exists';end if;
 for r in select * from (values
  ('auth','users','id','uuid'),('auth','users','email_confirmed_at','timestamp with time zone'),
  ('auth','users','is_anonymous','boolean'),('auth','users','raw_app_meta_data','jsonb'),('auth','users','banned_until','timestamp with time zone'),
  ('public','gacha_earned_draws','user_id','uuid'),('public','gacha_earned_draws','results','jsonb'),
  ('public','gacha_paid_draws','user_id','uuid'),('public','gacha_paid_draws','results','jsonb'),
  ('public','user_follows','follower_id','uuid'),('public','user_follows','followed_id','uuid'),
  ('mushiverse_onboarding','partners','owner','uuid'),('mushiverse_onboarding','partners','card_id','text')
 ) req(s,t,c,d) loop
 if not exists(select 1 from information_schema.columns col where col.table_schema=r.s and col.table_name=r.t and col.column_name=r.c and col.data_type=r.d)
 then raise exception 'ONLINE_OFF_PREFLIGHT missing or changed column %.%.%',r.s,r.t,r.c;end if;
 end loop;
end $preflight$;

-- Source supabase/candidates/mutual_friends_v1.sql
-- Candidate only, not an automatic migration. No legacy follow or wallet changes.

create schema if not exists mushiverse_friends;
revoke all on schema mushiverse_friends from public,anon,authenticated,service_role;
create table mushiverse_friends.members(
  uid uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  code text unique not null default ('MF-'||upper(replace(gen_random_uuid()::text,'-',''))),
  constraint valid_code check(code ~ '^MF-[A-F0-9]{32}$')
);
create table mushiverse_friends.pairs(
 id uuid primary key default gen_random_uuid(),
 lo uuid not null references mushiverse_friends.members(uid) on delete cascade,
 hi uuid not null references mushiverse_friends.members(uid) on delete cascade,
 sender uuid not null,
 state text not null check(state in ('pending','accepted','rejected','removed')),
 touched timestamptz not null default now(),
 unique(lo,hi),check(lo<hi and sender in(lo,hi))
);
create index friends_pairs_hi on mushiverse_friends.pairs(hi);
create table mushiverse_friends.blocks(
 blocker uuid references mushiverse_friends.members(uid) on delete cascade,
 blocked uuid references mushiverse_friends.members(uid) on delete cascade,
 primary key(blocker,blocked),check(blocker<>blocked)
);
create index friends_blocks_blocked on mushiverse_friends.blocks(blocked);
create table mushiverse_friends.attempts(uid uuid references auth.users(id) on delete cascade,at timestamptz not null default now());
create index friends_attempts_uid_at on mushiverse_friends.attempts(uid,at);
alter table mushiverse_friends.members enable row level security;
alter table mushiverse_friends.pairs enable row level security;
alter table mushiverse_friends.blocks enable row level security;
alter table mushiverse_friends.attempts enable row level security;
revoke all on all tables in schema mushiverse_friends from public,anon,authenticated,service_role;
-- Server-managed eligibility only. No client/user_metadata or new PII collection.
create function mushiverse_friends.eligible(p uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from auth.users where id=p and email_confirmed_at is not null
  and coalesce(is_anonymous,false)=false and raw_app_meta_data->'mushiverse_friends_eligible'='true'::jsonb
  and (banned_until is null or banned_until<=now()));
$$;
revoke all on function mushiverse_friends.eligible(uuid) from public,anon,authenticated,service_role;
create function public.mutual_friends_v1(p_uid uuid,p_action text,p_code text default null,p_pair uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m mushiverse_friends.members%rowtype; pair mushiverse_friends.pairs%rowtype;
 peer uuid; a uuid; b uuid; rows jsonb; cnt integer;
 denied jsonb:='{"ok":false,"reason":"unavailable"}';
begin
 if p_action not in ('status','join','search','request','accept','reject','cancel','remove','block','unblock','leave') or p_uid is null then return denied; end if;
 if not mushiverse_friends.eligible(p_uid) then return denied; end if;
 -- Serialize mutations, including leave/block vs request. Candidate bounded scale:
 -- global transaction lock is deliberately conservative; load test before rollout.
 if p_action<>'status' then perform pg_advisory_xact_lock(726061,1); end if;
 select * into m from mushiverse_friends.members where uid=p_uid;
 if p_action='join' then
   insert into mushiverse_friends.members(uid) values(p_uid) on conflict(uid) do nothing;
 elsif p_action='leave' then
   -- Keep block preferences and private member identifier; rotate contact code on opt-out.
   -- Existing pairs removed, no legacy data touched; opt-out via deleting membership
   -- would drop blocks, so instead use an explicit membership flag below.
   update mushiverse_friends.members set code='MF-'||upper(replace(gen_random_uuid()::text,'-','')),active=false where uid=p_uid;
   update mushiverse_friends.pairs set state='removed',touched=now() where lo=p_uid or hi=p_uid;
 elsif p_action in('search','request') then
   if m.uid is null or not m.active then return denied; end if;
   if p_code is null or p_code !~ '^MF-[A-F0-9]{32}$' then return '{"ok":false,"reason":"invalid"}'; end if;
   if (select count(*) from mushiverse_friends.attempts where uid=p_uid and at>now()-interval '1 hour')>=8 then return '{"ok":false,"reason":"rate_limited"}'; end if;
   delete from mushiverse_friends.attempts where uid=p_uid and at<=now()-interval '1 hour';
   insert into mushiverse_friends.attempts(uid) values(p_uid);
   select uid into peer from mushiverse_friends.members where code=p_code and active;
   if peer=p_uid then return '{"ok":false,"reason":"self"}'; end if;
   if peer is null or not mushiverse_friends.eligible(peer) or exists(select 1 from mushiverse_friends.blocks where (blocker=p_uid and blocked=peer) or (blocker=peer and blocked=p_uid)) then return '{"ok":false,"reason":"invalid"}'; end if;
   a:=least(peer,p_uid);b:=greatest(peer,p_uid);
   select * into pair from mushiverse_friends.pairs where lo=a and hi=b;
   if pair.state in ('pending','accepted') then return '{"ok":false,"reason":"exists"}'; end if;
   if pair.touched>now()-interval '1 day' then return '{"ok":false,"reason":"invalid"}'; end if;
   if (select count(*) from mushiverse_friends.pairs where (lo=peer or hi=peer) and state in ('pending','accepted'))>=100 or
      (select count(*) from mushiverse_friends.pairs where (lo=p_uid or hi=p_uid) and state in ('pending','accepted'))>=100 then return '{"ok":false,"reason":"invalid"}'; end if;
   if p_action='search' then return jsonb_build_object('ok',true,'found',true); end if;
   -- New ID after a rejected/removed request prevents old stale buttons accepting new requests.
   insert into mushiverse_friends.pairs(lo,hi,sender,state) values(a,b,p_uid,'pending')
   on conflict(lo,hi) do update set id=gen_random_uuid(),sender=p_uid,state='pending',touched=now();
 elsif p_action not in ('status') then
   if m.uid is null or not m.active then return denied; end if;
   select * into pair from mushiverse_friends.pairs where id=p_pair and p_uid in(lo,hi);
   if not found then return '{"ok":false,"reason":"invalid"}'; end if;
   peer:=case when p_uid=pair.lo then pair.hi else pair.lo end;
   if p_action='block' then
     insert into mushiverse_friends.blocks(blocker,blocked) values(p_uid,peer) on conflict do nothing;
     update mushiverse_friends.pairs set state='removed',touched=now() where id=p_pair;
   elsif p_action='unblock' then
     delete from mushiverse_friends.blocks where blocker=p_uid and blocked=peer;
   elsif p_action='accept' then
     if pair.state<>'pending' or pair.sender=p_uid or not mushiverse_friends.eligible(peer)
       or exists(select 1 from mushiverse_friends.blocks where (blocker=p_uid and blocked=peer) or (blocker=peer and blocked=p_uid)) then return '{"ok":false,"reason":"invalid"}'; end if;
     update mushiverse_friends.pairs set state='accepted',touched=now() where id=p_pair;
   elsif (p_action='reject' and pair.state='pending' and pair.sender<>p_uid)
      or (p_action='cancel' and pair.state='pending' and pair.sender=p_uid)
      or (p_action='remove' and pair.state='accepted') then
      update mushiverse_friends.pairs set state=case when p_action='reject' then 'rejected' else 'removed' end,touched=now() where id=p_pair;
   else return '{"ok":false,"reason":"invalid"}'; end if;
 end if;
 if p_action='join' then update mushiverse_friends.members set active=true where uid=p_uid; end if;
 select * into m from mushiverse_friends.members where uid=p_uid;
 if m.uid is null or not m.active then return jsonb_build_object('ok',true,'joined',false,'code',null,'count',0,'pending',0,'rows','[]'::jsonb); end if;
 -- Only participant-scoped opaque relationship IDs, direction and state. No UID,
 -- email, personal name or counterpart code returned. Block status only to blocker.
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'state',v.state,'direction',v.direction,'label',left(v.id::text,8)) order by v.id),'[]'::jsonb),
 count(*) filter(where v.state='accepted') into rows,cnt
 from (select p.id,case when exists(select 1 from mushiverse_friends.blocks z where z.blocker=p_uid and z.blocked=q.peer) then 'blocked' else p.state end state,
  case when p.sender=p_uid then 'outgoing' else 'incoming' end direction
  from mushiverse_friends.pairs p cross join lateral (select case when p.lo=p_uid then p.hi else p.lo end peer) q
  where p_uid in(p.lo,p.hi) and
   (exists(select 1 from mushiverse_friends.blocks z where z.blocker=p_uid and z.blocked=q.peer) or
    (p.state in ('pending','accepted') and mushiverse_friends.eligible(q.peer)
     and not exists(select 1 from mushiverse_friends.blocks z where z.blocker=q.peer and z.blocked=p_uid)))) v;
 return jsonb_build_object('ok',true,'joined',true,'code',m.code,'count',cnt,'pending',(select count(*) from jsonb_array_elements(rows) r where r->>'state'='pending' and r->>'direction'='incoming'),'rows',rows);
end;$$;
revoke all on function public.mutual_friends_v1(uuid,text,text,uuid) from public,anon,authenticated;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/friend_duel_v1.sql
-- Isolated candidate only; no wallet writes, no reward handling.

create schema mushiverse_friend_duel;
revoke all on schema mushiverse_friend_duel from public,anon,authenticated,service_role;
create table mushiverse_friend_duel.matches(
 id uuid primary key default gen_random_uuid(), relationship uuid not null,
 a uuid not null references auth.users(id) on delete cascade,
 b uuid not null references auth.users(id) on delete cascade,
 a_card jsonb not null,b_card jsonb,
 phase text not null default 'invited' check(phase in('invited','init','playing','finished','expired','declined','cancelled')),
 turn integer not null default 0, revision integer not null default 0,
 deadline timestamptz not null default(now()+interval '5 minutes'), game jsonb,
 a_hand text,b_hand text,a_special boolean,b_special boolean,
 created_at timestamptz not null default now(),
 check(a<>b),check(a_hand is null or a_hand in('rock','scissors','paper')),
 check(b_hand is null or b_hand in('rock','scissors','paper'))
);
create index friend_duel_a on mushiverse_friend_duel.matches(a,created_at desc);
create index friend_duel_b on mushiverse_friend_duel.matches(b,created_at desc);
alter table mushiverse_friend_duel.matches enable row level security;
revoke all on mushiverse_friend_duel.matches from public,anon,authenticated,service_role;
-- One common, server-only ownership source. A first-partner receipt is a card,
-- not a purchased/earned draw: never fabricate a zero-cost wallet transaction.
-- The starter candidate may not be installed yet; existing installations behave
-- exactly as before. The private helper is callable only by its owning server RPC.
create function mushiverse_friend_duel.owned_receipt_items(p_uid uuid) returns setof jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
 return query select item
 from (select results from public.gacha_earned_draws where user_id=p_uid union all
       select results from public.gacha_paid_draws where user_id=p_uid) receipts
 cross join lateral jsonb_array_elements(case when jsonb_typeof(receipts.results)='array' then receipts.results else '[]'::jsonb end) item;
 if pg_catalog.to_regclass('mushiverse_onboarding.partners') is not null then
  return query select jsonb_build_object('card_id',pg_catalog.substring(partner.card_id,12)::integer,'rarity','N')
  from mushiverse_onboarding.partners partner
  where partner.owner=p_uid and partner.card_id ~ '^mv-classic-(00[1-9]|0[1-3][0-9]|040)$';
 end if;
end;
$$;
revoke all on function mushiverse_friend_duel.owned_receipt_items(uuid) from public,anon,authenticated,service_role;
create function mushiverse_friend_duel.owned(p_uid uuid,p_id integer) returns jsonb
language sql stable security invoker set search_path='' as $$
 select case when count(*)>0 then jsonb_build_object('card_id',p_id,'copies',least(count(*),100),
  'rarity',(array_agg(c->>'rarity' order by array_position(array['N','R','SR','SSR'],c->>'rarity') desc))[1]) end
 from mushiverse_friend_duel.owned_receipt_items(p_uid) c
 where p_id between 1 and 100 and c->'card_id'=to_jsonb(p_id) and c->>'rarity' in ('N','R','SR','SSR')
$$;
revoke all on function mushiverse_friend_duel.owned(uuid,integer) from public,anon,authenticated,service_role;
create function mushiverse_friend_duel.allowed(p_rel uuid,p_a uuid,p_b uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select mushiverse_friends.eligible(p_a) and mushiverse_friends.eligible(p_b)
  and exists(select 1 from mushiverse_friends.pairs where id=p_rel and lo=least(p_a,p_b) and hi=greatest(p_a,p_b) and state='accepted')
  and exists(select 1 from mushiverse_friends.members where uid=p_a and active)
  and exists(select 1 from mushiverse_friends.members where uid=p_b and active)
  and not exists(select 1 from mushiverse_friends.blocks where (blocker=p_a and blocked=p_b) or(blocker=p_b and blocked=p_a))
$$;
revoke all on function mushiverse_friend_duel.allowed(uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Service role only. All mutations serialized with the friendship/block lock;
-- production scaling requires profiling and replacing global lock after review.
-- Raw internal match is returned to trusted service only, NEVER browser.
create function public.friend_duel_v1(p_uid uuid,p_action text,p_match uuid default null,p_rel uuid default null,p_card integer default null,
 p_turn integer default null,p_hand text default null,p_special boolean default null,p_revision integer default null,p_game jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m mushiverse_friend_duel.matches%rowtype; p mushiverse_friends.pairs%rowtype; peer uuid;c jsonb;
 ts timestamptz; bad jsonb:='{"ok":false,"reason":"unavailable"}'; invalid jsonb:='{"ok":false,"reason":"invalid"}';
begin
 if p_uid is null or p_action not in('list','cards','invite','accept','decline','cancel','status','hand','initialize','settle') then return bad; end if;
 if not mushiverse_friends.eligible(p_uid) then return bad; end if;
 perform pg_advisory_xact_lock(726061,1);
 ts:=clock_timestamp();
 if p_action='cards' then
  return jsonb_build_object('ok',true,'cards',coalesce((select jsonb_agg(s order by (s->>'card_id')::integer) from
   (select jsonb_build_object('card_id',(item->>'card_id')::integer,'copies',least(count(*),100),
      'rarity',(array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]) s
    from mushiverse_friend_duel.owned_receipt_items(p_uid) item
    where item->>'card_id' in (select generate_series(1,100)::text) and jsonb_typeof(item->'card_id')='number' and item->>'rarity' in ('N','R','SR','SSR')
    group by item->>'card_id') cards),'[]'::jsonb),'server_now',clock_timestamp());
 elsif p_action='list' then
  -- Only participant rows; filter revoked connections, no card IDs/choices here.
  return jsonb_build_object('ok',true,'items',coalesce((select jsonb_agg(to_jsonb(x)) from
    (select id,relationship,case when a=p_uid then 'outgoing' else 'incoming' end direction,phase,deadline
     from mushiverse_friend_duel.matches where p_uid in(a,b) and phase in('invited','init','playing') and
     mushiverse_friend_duel.allowed(relationship,a,b) and (phase<>'invited' or deadline>ts) order by created_at desc limit 20)x),'[]'::jsonb),'server_now',clock_timestamp());
 elsif p_action='invite' then
  select * into p from mushiverse_friends.pairs where id=p_rel and p_uid in(lo,hi);
  if not found then return invalid; end if;
  peer:=case when p.lo=p_uid then p.hi else p.lo end;
  if not mushiverse_friend_duel.allowed(p_rel,p_uid,peer) then return invalid; end if;
  c:=mushiverse_friend_duel.owned(p_uid,p_card);if c is null then return '{"ok":false,"reason":"not_owned"}'; end if;
  -- Expire stale invited/playing-without-both-locks rows before admission.
  update mushiverse_friend_duel.matches set phase='expired',a_hand=null,b_hand=null,
    a_special=null,b_special=null,revision=revision+1
   where (p_uid in(a,b) or peer in(a,b)) and phase in('invited','playing') and deadline<=ts
     and (phase='invited' or a_hand is null or b_hand is null);
  select * into m from mushiverse_friend_duel.matches where relationship=p_rel and a=p_uid and b=peer and phase='invited' and deadline>ts;
  if found then return jsonb_build_object('ok',true,'match',to_jsonb(m),'server_now',clock_timestamp());end if;
  if exists(select 1 from mushiverse_friend_duel.matches where phase in('invited','init','playing') and (p_uid in(a,b) or peer in(a,b))) then return '{"ok":false,"reason":"busy"}'; end if;
  if (select count(*) from mushiverse_friend_duel.matches where a=p_uid and created_at>ts-interval '1 hour')>=10 then return '{"ok":false,"reason":"rate_limited"}'; end if;
  insert into mushiverse_friend_duel.matches(relationship,a,b,a_card,deadline) values(p_rel,p_uid,peer,c,ts+interval '5 minutes') returning * into m;
 else
  select * into m from mushiverse_friend_duel.matches where id=p_match and p_uid in(a,b) for update;
  if not found then return invalid; end if;
  if not mushiverse_friend_duel.allowed(m.relationship,m.a,m.b) then
   if m.phase in('invited','init','playing') then
    update mushiverse_friend_duel.matches set phase='cancelled',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id;
   end if;
   -- do not return any data after block/remove/eligibility loss.
   return '{"ok":false,"reason":"ended"}';
  end if;
  if m.phase in('invited','playing') and m.deadline<=ts and (m.phase='invited' or m.a_hand is null or m.b_hand is null) then
   update mushiverse_friend_duel.matches set phase='expired',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id returning * into m;
  end if;
  if p_action='status' then null;
  elsif p_action='accept' then
   if p_uid<>m.b then return invalid;end if;
   if m.phase='init' or m.phase='playing' then return jsonb_build_object('ok',true,'match',to_jsonb(m),'server_now',clock_timestamp());end if;
   if m.phase<>'invited' then return invalid;end if;
   c:=mushiverse_friend_duel.owned(p_uid,p_card);if c is null then return '{"ok":false,"reason":"not_owned"}';end if;
   -- Revalidate inviter ownership before beginning.
   if mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::integer) is null then return invalid;end if;
   update mushiverse_friend_duel.matches set phase='init',b_card=c,revision=revision+1 where id=m.id returning * into m;
  elsif p_action='decline' and m.phase='invited' and p_uid=m.b then
   update mushiverse_friend_duel.matches set phase='declined',revision=revision+1 where id=m.id returning * into m;
  elsif p_action='cancel' and m.phase in('invited','init','playing') then
   update mushiverse_friend_duel.matches set phase='cancelled',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id returning * into m;
  elsif p_action='hand' then
   if m.phase='playing' and p_turn=m.turn and ts<m.deadline and p_hand in('rock','scissors','paper') and p_special is not null then
    if p_uid=m.a and m.a_hand is null then
      update mushiverse_friend_duel.matches set a_hand=p_hand,a_special=p_special,revision=revision+1 where id=m.id returning * into m;
    elsif p_uid=m.b and m.b_hand is null then
      update mushiverse_friend_duel.matches set b_hand=p_hand,b_special=p_special,revision=revision+1 where id=m.id returning * into m;
    end if;
   end if;
  elsif p_action='initialize' then
   if m.phase='init' and p_revision=m.revision and jsonb_typeof(p_game)='object' and p_game->>'turn'='0' then
    update mushiverse_friend_duel.matches set phase='playing',game=p_game,deadline=ts+interval '10 seconds',revision=revision+1 where id=m.id returning * into m;
   end if;
  elsif p_action='settle' then
   if m.phase='playing' and p_revision=m.revision and m.a_hand is not null and m.b_hand is not null
      and jsonb_typeof(p_game)='object' and p_game->>'turn'=(m.turn+1)::text then
    if p_game->>'winner' is not null and not((p_game->>'winner'='player' and p_game->'cpu'->0->>'hp'='0') or(p_game->>'winner'='cpu' and p_game->'player'->0->>'hp'='0')) then return invalid;end if;
    update mushiverse_friend_duel.matches set phase=case when p_game->>'winner' is null then 'playing' else 'finished' end,game=p_game,
    turn=turn+1,deadline=ts+interval '10 seconds',a_hand=null,b_hand=null,a_special=null,b_special=null,revision=revision+1 where id=m.id returning * into m;
   end if;
  else return invalid;
  end if;
 end if;
 return jsonb_build_object('ok',true,'match',to_jsonb(m),'server_now',clock_timestamp());
end$$;
revoke all on function public.friend_duel_v1(uuid,text,uuid,uuid,integer,integer,text,boolean,integer,jsonb) from public,anon,authenticated;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/online_private_phase1_v2.sql
-- V2 phase 1: isolated candidate ONLY (never auto-run migrations).
-- Private code lobby and reserved two verified cards. No combat/rewards/production.

create schema mushiverse_online_v2;
revoke all on schema mushiverse_online_v2 from public,anon,authenticated,service_role;
create table mushiverse_online_v2.battle_system_config(
 id int primary key check(id=1), private_enabled boolean not null default false,
 ranked_enabled boolean not null default false check(not ranked_enabled),
 combat_enabled boolean not null default false,
 max_active_matches int not null default 80 check(max_active_matches between 1 and 100),
 max_queue_size int not null default 200 check(max_queue_size between 1 and 200));
insert into mushiverse_online_v2.battle_system_config(id) values(1);
create table mushiverse_online_v2.battle_rooms(
 id uuid primary key default gen_random_uuid(),
 code text not null check(code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'),
 a uuid not null references auth.users(id) on delete cascade,
 b uuid references auth.users(id) on delete cascade,
 a_card jsonb not null, b_card jsonb,
 status text not null default 'waiting' check(status in('waiting','ready','playing','finished','expired','cancelled')),
 expires_at timestamptz not null, created_at timestamptz not null default clock_timestamp(),
 check(a<>b), check((status not in('ready','playing','finished')) or (b is not null and b_card is not null)));
create unique index online_waiting_code on mushiverse_online_v2.battle_rooms(code) where status='waiting';
create index online_expiry on mushiverse_online_v2.battle_rooms(expires_at) where status in('waiting','ready','playing');
create table mushiverse_online_v2.battle_active_players(
 user_id uuid primary key references auth.users(id) on delete cascade,
 room_id uuid not null references mushiverse_online_v2.battle_rooms(id) on delete cascade,
 state text not null default 'waiting' check(state in('waiting','queued','playing')));
create index online_active_room on mushiverse_online_v2.battle_active_players(room_id);
create table mushiverse_online_v2.room_join_attempts(
 uid uuid not null references auth.users(id) on delete cascade,
 at timestamptz not null default clock_timestamp(), failed boolean not null default true);
create index online_attempts_uid_at on mushiverse_online_v2.room_join_attempts(uid,at desc);
create table mushiverse_online_v2.room_join_cooldowns(
 uid uuid primary key references auth.users(id) on delete cascade,
 consecutive int not null default 0 check(consecutive>=0), cooldown_until timestamptz);
-- No picks/results publication before combat is implemented. Even owner has no table grants.
alter table mushiverse_online_v2.battle_system_config enable row level security;
alter table mushiverse_online_v2.battle_rooms enable row level security;
alter table mushiverse_online_v2.battle_active_players enable row level security;
alter table mushiverse_online_v2.room_join_attempts enable row level security;
alter table mushiverse_online_v2.room_join_cooldowns enable row level security;
revoke all on all tables in schema mushiverse_online_v2 from public,anon,authenticated,service_role;

-- CSPRNG UUID first six bytes (avoids fixed UUID version/variant bits);
-- each uniformly random byte maps without modulo bias into the 32-char alphabet.
create function mushiverse_online_v2.room_code() returns text
language plpgsql volatile security invoker set search_path='' as $$
declare bytes bytea:=decode(substr(replace(gen_random_uuid()::text,'-',''),1,12),'hex');
 alpha constant text:='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; result text:=''; i int;
begin
 for i in 0..5 loop result:=result||substr(alpha,1+get_byte(bytes,i)%32,1);end loop;
 return result;
end$$;
create function mushiverse_online_v2.sweep(t timestamptz) returns void
language plpgsql security invoker set search_path='' as $$
begin
 update mushiverse_online_v2.battle_rooms set status='expired'
 where status in('waiting','ready','playing') and expires_at<=t;
 delete from mushiverse_online_v2.battle_active_players p using mushiverse_online_v2.battle_rooms r
 where p.room_id=r.id and r.status not in('waiting','ready','playing');
end$$;
create function mushiverse_online_v2.occupied(p uuid,t timestamptz) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from mushiverse_online_v2.battle_active_players x
  join mushiverse_online_v2.battle_rooms r on r.id=x.room_id
  where x.user_id=p and r.status in('waiting','ready','playing') and r.expires_at>t)
 or exists(select 1 from mushiverse_friend_duel.matches m where p in(m.a,m.b) and
  (m.phase='init' or (m.phase='invited' and m.deadline>t) or
   (m.phase='playing' and (m.deadline>t or (m.a_hand is not null and m.b_hand is not null)))))
$$;
-- Same lock as friend-duel v1. Both directions enforce occupancy. No friend data mutation.
create function mushiverse_online_v2.guard_friend() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(726061,1);
 if new.phase in('invited','init','playing') and exists(
  select 1 from mushiverse_online_v2.battle_active_players p
   join mushiverse_online_v2.battle_rooms r on r.id=p.room_id
  where p.user_id in(new.a,new.b) and r.status in('waiting','ready','playing') and r.expires_at>clock_timestamp())
 then raise exception 'ALREADY_IN_BATTLE'; end if;
 return new;
end$$;
create trigger online_guard_friend before insert or update of phase,a,b on mushiverse_friend_duel.matches
for each row execute function mushiverse_online_v2.guard_friend();
-- No legacy PVP tables or endpoints are installed in the production-shape candidate.
create function mushiverse_online_v2.view_room(r mushiverse_online_v2.battle_rooms,u uuid,t timestamptz) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('ok',true,'room',jsonb_build_object('id',r.id,'status',r.status,
  'code',case when u=r.a and r.status='waiting' then r.code else null end,
  'mode','private','expiresAt',r.expires_at,'yourCard',case when u=r.a then r.a_card else r.b_card end,
  'opponentReady',r.b is not null),'serverNow',t)
 where u in(r.a,r.b)
$$;
-- Client RPC: input card is ID only, caller identity always derived from auth.uid().
-- Existing card ownership proof is read-only trusted earned/paid and first-partner receipts; fail closed
-- for any local-only/non-classic/LR card until authoritative all-400 ownership exists.
create function public.battle_private_lobby_v2(p_action text,p_card int default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t timestamptz; r mushiverse_online_v2.battle_rooms%rowtype;
 config mushiverse_online_v2.battle_system_config%rowtype; c jsonb; code text; i int;
 fails int; until_time timestamptz; unavailable constant jsonb:='{"ok":false,"reason":"ROOM_UNAVAILABLE"}';
begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}'; end if;
 if p_action is null or p_action not in('create','join','state','cancel','capabilities','cards') then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_catalog.pg_advisory_xact_lock(726061,1);
 t:=pg_catalog.clock_timestamp();
 select * into config from mushiverse_online_v2.battle_system_config where id=1;
 if not found or not config.private_enabled then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_action in('capabilities','cards') then
  if p_card is not null or p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  if p_action='capabilities' then return jsonb_build_object('ok',true,'available',config.combat_enabled,'serverNow',t);end if;
  if not config.combat_enabled then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
  return jsonb_build_object('ok',true,'serverNow',t,'cards',coalesce((select jsonb_agg(s order by (s->>'card_id')::integer) from
   (select jsonb_build_object('card_id',(item->>'card_id')::integer,'copies',least(count(*),100),
      'rarity',(array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]) s
    from mushiverse_friend_duel.owned_receipt_items(u) item
    where item->>'card_id' in (select generate_series(1,100)::text) and jsonb_typeof(item->'card_id')='number' and item->>'rarity' in ('N','R','SR','SSR')
    group by item->>'card_id') cards),'[]'::jsonb));
 end if;
 perform mushiverse_online_v2.sweep(t);
 if p_action in('state','cancel') then
  if p_card is not null or p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  select m.* into r from mushiverse_online_v2.battle_active_players p
    join mushiverse_online_v2.battle_rooms m on m.id=p.room_id where p.user_id=u;
  if not found then return jsonb_build_object('ok',true,'room',null,'serverNow',t);end if;
  if p_action='cancel' then
   update mushiverse_online_v2.battle_rooms set status='cancelled' where id=r.id returning * into r;
   delete from mushiverse_online_v2.battle_active_players where room_id=r.id;
  end if;
  return mushiverse_online_v2.view_room(r,u,t);
 end if;
 if p_action='create' then
  if p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
  c:=mushiverse_friend_duel.owned(u,p_card);
  if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
  if (select count(*) from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing'))>= config.max_active_matches then
   return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  for i in 1..10 loop
   code:=mushiverse_online_v2.room_code();
   begin
    insert into mushiverse_online_v2.battle_rooms(code,a,a_card,expires_at)
     values(code,u,c,t+interval '15 minutes') returning * into r;
    exit;
   exception when unique_violation then null;
   end;
  end loop;
  if r.id is null then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
  return mushiverse_online_v2.view_room(r,u,t);
 end if;
 -- Count invalid-format/nonexistent/full/expired attempts too, never reveal room reason.
 delete from mushiverse_online_v2.room_join_attempts where uid=u and at<=t-interval '1 hour';
 select cooldown_until into until_time from mushiverse_online_v2.room_join_cooldowns where uid=u;
 if until_time>t then return unavailable;end if;
 if until_time is not null then
  update mushiverse_online_v2.room_join_cooldowns set cooldown_until=null,consecutive=0 where uid=u;
 end if;
 if (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 minute')>=5
 or (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 hour')>=20 then return unavailable;end if;
 insert into mushiverse_online_v2.room_join_attempts(uid,at) values(u,t);
 if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
 c:=mushiverse_friend_duel.owned(u,p_card);
 if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
 select * into r from mushiverse_online_v2.battle_rooms m
  where m.code=p_code and p_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
  and m.status='waiting' and m.expires_at>t and m.b is null and m.a<>u
  and mushiverse_friends.eligible(m.a)
  and not exists(select 1 from mushiverse_friends.blocks b where (b.blocker=u and b.blocked=m.a) or(b.blocker=m.a and b.blocked=u))
  for update;
 if not found or mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int) is null then
  insert into mushiverse_online_v2.room_join_cooldowns(uid,consecutive) values(u,1)
  on conflict(uid) do update set consecutive=mushiverse_online_v2.room_join_cooldowns.consecutive+1
  returning consecutive into fails;
  if fails>=5 then update mushiverse_online_v2.room_join_cooldowns set cooldown_until=t+interval '5 minutes' where uid=u;end if;
  return unavailable;
 end if;
 -- No active friend/legacy row can be inserted while room reservation exists:
 -- trigger shares the admission lock. Snapshot owner again at the actual join.
 update mushiverse_online_v2.battle_rooms set b=u,b_card=c,a_card=mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int),status='ready'
  where id=r.id returning * into r;
 insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
 update mushiverse_online_v2.room_join_attempts set failed=false where uid=u and at=t;
 delete from mushiverse_online_v2.room_join_cooldowns where uid=u;
 return mushiverse_online_v2.view_room(r,u,t);
end$$;
revoke all on all functions in schema mushiverse_online_v2 from public,anon,authenticated,service_role;
revoke all on function public.battle_private_lobby_v2(text,int,text) from public,anon,authenticated,service_role;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/online_private_phase2_v2.sql
-- V2 phase 2: isolated, additive private-combat candidate after phase1.
-- Same trusted solo engine as CPU and existing friend duel. No ranked/reward/Realtime.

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
revoke all on function public.battle_private_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb) from public,anon,authenticated;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/online_private_passphrase_v3.sql
-- Isolated V3 custom room passphrases. Apply after phase2; never auto-run in production.
-- No asset, combat, rating, friend or invite data changes. Both original gates and the new gate default OFF.

alter table mushiverse_online_v2.battle_system_config
 add column passphrase_enabled boolean not null default false;
alter table mushiverse_online_v2.battle_rooms
 add column passphrase_key bytea check(passphrase_key is null or octet_length(passphrase_key)=32);
create unique index online_waiting_passphrase on mushiverse_online_v2.battle_rooms(passphrase_key)
 where status='waiting' and passphrase_key is not null;

-- A per-installation, non-exposed random 244-bit secret. No raw passphrase
-- or client digest is stored. Client sends a fixed-length, domain-separated
-- SHA-256 token; server suffix-peppers it to prohibit offline guesses without secret.
-- A token is a credential; never expose it to another user or persist in localStorage.
create table mushiverse_online_v2.passphrase_pepper(
 id int primary key check(id=1), secret bytea not null check(octet_length(secret)=32));
alter table mushiverse_online_v2.passphrase_pepper enable row level security;
revoke all on mushiverse_online_v2.passphrase_pepper from public,anon,authenticated,service_role;
insert into mushiverse_online_v2.passphrase_pepper values(1,
 pg_catalog.decode(replace(pg_catalog.gen_random_uuid()::text,'-','')||replace(pg_catalog.gen_random_uuid()::text,'-',''),'hex'));
create function mushiverse_online_v2.passphrase_key(p_token text) returns bytea
language sql stable security invoker set search_path='' as $$
 select pg_catalog.sha256(pg_catalog.decode(substr(p_token,4),'hex')||secret)
 from mushiverse_online_v2.passphrase_pepper
 where id=1 and p_token ~ '^v3:[0-9a-f]{64}$'
$$;
revoke all on function mushiverse_online_v2.passphrase_key(text) from public,anon,authenticated,service_role;

-- Use the existing view (including later social extension), but never expose
-- the hidden random legacy code or passphrase lookup key of a custom room.
create function mushiverse_online_v2.passphrase_lobby_view(r mushiverse_online_v2.battle_rooms,u uuid,t timestamptz) returns jsonb
language sql stable security invoker set search_path='' as $$
 select case when r.passphrase_key is null then v
 else jsonb_set(jsonb_set(v,'{room,code}','null'::jsonb),'{room,customPassphrase}','true'::jsonb)
 end from (select mushiverse_online_v2.view_room(r,u,t) v) s
$$;
revoke all on function mushiverse_online_v2.passphrase_lobby_view(mushiverse_online_v2.battle_rooms,uuid,timestamptz) from public,anon,authenticated,service_role;
create or replace function public.battle_private_lobby_v2(p_action text,p_card int default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t timestamptz; r mushiverse_online_v2.battle_rooms%rowtype;
 config mushiverse_online_v2.battle_system_config%rowtype; c jsonb; code text; i int; lookup_key bytea;
 fails int; until_time timestamptz; unavailable constant jsonb:='{"ok":false,"reason":"ROOM_UNAVAILABLE"}';
begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}'; end if;
 if p_action is null or p_action not in('create','join','state','cancel','capabilities','cards') then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_catalog.pg_advisory_xact_lock(726061,1);
 t:=pg_catalog.clock_timestamp();
 select * into config from mushiverse_online_v2.battle_system_config where id=1;
 if not found or not config.private_enabled then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_action in('capabilities','cards') then
  if p_card is not null or p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  if p_action='capabilities' then return jsonb_build_object('ok',true,'available',config.combat_enabled,'customPassphrase',config.passphrase_enabled,'serverNow',t);end if;
  if not config.combat_enabled then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
  return jsonb_build_object('ok',true,'serverNow',t,'cards',coalesce((select jsonb_agg(s order by (s->>'card_id')::integer) from
   (select jsonb_build_object('card_id',(item->>'card_id')::integer,'copies',least(count(*),100),
      'rarity',(array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]) s
    from mushiverse_friend_duel.owned_receipt_items(u) item
    where item->>'card_id' in (select generate_series(1,100)::text) and jsonb_typeof(item->'card_id')='number' and item->>'rarity' in ('N','R','SR','SSR')
    group by item->>'card_id') cards),'[]'::jsonb));
 end if;
 perform mushiverse_online_v2.sweep(t);
 if p_action in('state','cancel') then
  if p_card is not null or p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  select m.* into r from mushiverse_online_v2.battle_active_players p
    join mushiverse_online_v2.battle_rooms m on m.id=p.room_id where p.user_id=u;
  if not found then return jsonb_build_object('ok',true,'room',null,'serverNow',t);end if;
  if p_action='cancel' then
   update mushiverse_online_v2.battle_rooms set status='cancelled' where id=r.id returning * into r;
   delete from mushiverse_online_v2.battle_active_players where room_id=r.id;
  end if;
  return mushiverse_online_v2.passphrase_lobby_view(r,u,t);
 end if;
 if p_action='create' then
  if p_code is not null then
   if not config.passphrase_enabled or p_code !~ '^v3:[0-9a-f]{64}$' then return '{"ok":false,"reason":"INVALID"}';end if;
   -- Creation is also an existence probe: share the authenticated admission
   -- budget with joins, including repeated duplicate custom-phrase creation.
   delete from mushiverse_online_v2.room_join_attempts where uid=u and at<=t-interval '1 hour';
   select cooldown_until into until_time from mushiverse_online_v2.room_join_cooldowns where uid=u;
   if until_time>t then return unavailable;end if;
   if (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 minute')>=5
    or (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 hour')>=20 then return unavailable;end if;
   insert into mushiverse_online_v2.room_join_attempts(uid,at) values(u,t);
   if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
   lookup_key:=mushiverse_online_v2.passphrase_key(p_code);
   if lookup_key is null then return unavailable;end if;
   if exists(select 1 from mushiverse_online_v2.battle_rooms m where m.status='waiting' and m.passphrase_key=lookup_key) then return unavailable;end if;
  end if;
  if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
  c:=mushiverse_friend_duel.owned(u,p_card);
  if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
  if (select count(*) from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing'))>= config.max_active_matches then
   return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  for i in 1..10 loop
   code:=mushiverse_online_v2.room_code();
   begin
    insert into mushiverse_online_v2.battle_rooms(code,a,a_card,expires_at,passphrase_key)
     values(code,u,c,t+interval '15 minutes',lookup_key) returning * into r;
    exit;
   exception when unique_violation then null;
   end;
  end loop;
  if r.id is null then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
  return mushiverse_online_v2.passphrase_lobby_view(r,u,t);
 end if;
 -- Count invalid-format/nonexistent/full/expired attempts too, never reveal room reason.
 delete from mushiverse_online_v2.room_join_attempts where uid=u and at<=t-interval '1 hour';
 select cooldown_until into until_time from mushiverse_online_v2.room_join_cooldowns where uid=u;
 if until_time>t then return unavailable;end if;
 if until_time is not null then
  update mushiverse_online_v2.room_join_cooldowns set cooldown_until=null,consecutive=0 where uid=u;
 end if;
 if (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 minute')>=5
 or (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 hour')>=20 then return unavailable;end if;
 insert into mushiverse_online_v2.room_join_attempts(uid,at) values(u,t);
 if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
 c:=mushiverse_friend_duel.owned(u,p_card);
 if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
 if config.passphrase_enabled and p_code ~ '^v3:[0-9a-f]{64}$' then lookup_key:=mushiverse_online_v2.passphrase_key(p_code);end if;
 select * into r from mushiverse_online_v2.battle_rooms m
  where ((m.passphrase_key is null and m.code=p_code and p_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$')
     or (lookup_key is not null and m.passphrase_key=lookup_key))
  and m.status='waiting' and m.expires_at>t and m.b is null and m.a<>u
  and mushiverse_friends.eligible(m.a)
  and not exists(select 1 from mushiverse_friends.blocks b where (b.blocker=u and b.blocked=m.a) or(b.blocker=m.a and b.blocked=u))
  for update;
 if not found or mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int) is null then
  insert into mushiverse_online_v2.room_join_cooldowns(uid,consecutive) values(u,1)
  on conflict(uid) do update set consecutive=mushiverse_online_v2.room_join_cooldowns.consecutive+1
  returning consecutive into fails;
  if fails>=5 then update mushiverse_online_v2.room_join_cooldowns set cooldown_until=t+interval '5 minutes' where uid=u;end if;
  return unavailable;
 end if;
 -- No active friend/legacy row can be inserted while room reservation exists:
 -- trigger shares the admission lock. Snapshot owner again at the actual join.
 update mushiverse_online_v2.battle_rooms set b=u,b_card=c,a_card=mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int),status='ready'
  where id=r.id returning * into r;
 insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
 update mushiverse_online_v2.room_join_attempts set failed=false where uid=u and at=t;
 delete from mushiverse_online_v2.room_join_cooldowns where uid=u;
 return mushiverse_online_v2.passphrase_lobby_view(r,u,t);
end$$;

revoke all on function public.battle_private_lobby_v2(text,int,text) from public,anon,authenticated,service_role;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/online_ranked_foundation_v2.sql
-- Online V2 ranked foundation, isolated candidate ONLY. Not a migration/deployment.
-- Apply after private phase1 (and re-audit after private combat phase2). No asset writes.

create schema mushiverse_ranked_v2;
revoke all on schema mushiverse_ranked_v2 from public,anon,authenticated,service_role;
-- Separate isolated gate: phase1's production-style ranked gate remains hard OFF.
create table mushiverse_ranked_v2.config(
 id int primary key check(id=1), enabled boolean not null default false);
insert into mushiverse_ranked_v2.config(id) values(1);
create table mushiverse_ranked_v2.verified_country(
 user_id uuid primary key references auth.users(id) on delete cascade,
 country_code text not null check(country_code ~ '^[A-Z]{2}$'));
create table mushiverse_ranked_v2.season_ratings(
 season date not null check(season= date_trunc('month',season::timestamp)::date),
 user_id uuid not null references auth.users(id) on delete cascade,
 public_alias uuid not null default gen_random_uuid(),
 country_code text check(country_code is null or country_code ~ '^[A-Z]{2}$'),
 rating int not null default 1000 check(rating between 0 and 1000000),
 rated_played int not null default 0 check(rated_played>=0),
 total_played int not null default 0 check(total_played>=rated_played),
 primary key(season,user_id), unique(season,public_alias));
create index ranked_world on mushiverse_ranked_v2.season_ratings(season,rating desc,public_alias) where rated_played>0;
create index ranked_domestic on mushiverse_ranked_v2.season_ratings(season,country_code,rating desc,public_alias) where rated_played>0;
create table mushiverse_ranked_v2.matches(
 id uuid primary key default gen_random_uuid(),
 season date not null check(season=date_trunc('month',season::timestamp)::date),
 a uuid not null references auth.users(id), b uuid not null references auth.users(id),
 a_card jsonb not null,b_card jsonb not null,
 status text not null default 'reserved' check(status in('reserved','playing','finished','cancelled')),
 created_at timestamptz not null default clock_timestamp(), reservation_end timestamptz not null,
 started_at timestamptz, finished_at timestamptz,
 rating_applied boolean not null default false, check(a<>b),
 check((status not in('playing','finished')) or started_at is not null),
 check((status<>'finished') or (finished_at is not null and rating_applied)));
create table mushiverse_ranked_v2.reservations(
 user_id uuid primary key references auth.users(id) on delete cascade,
 season date not null, card jsonb not null,
 state text not null check(state in('queued','paired','playing')), 
 joined_at timestamptz not null, lease_until timestamptz,
 match_id uuid references mushiverse_ranked_v2.matches(id),
 foreign key(season,user_id) references mushiverse_ranked_v2.season_ratings(season,user_id),
 check((state='queued' and match_id is null and lease_until is not null)
  or (state='paired' and match_id is not null and lease_until is not null)
  or (state='playing' and match_id is not null and lease_until is null)));
create index ranked_queue on mushiverse_ranked_v2.reservations(season,joined_at) where state='queued';
create index ranked_reservation_match on mushiverse_ranked_v2.reservations(match_id);
create table mushiverse_ranked_v2.pair_daily(
 day_jst date not null, lo uuid not null references auth.users(id), hi uuid not null references auth.users(id),
 applied_count smallint not null check(applied_count between 1 and 3), check(lo<hi),
 primary key(day_jst,lo,hi));
-- Append-only outcome/rating ledger. No external insert/update privileges. No coins.
create table mushiverse_ranked_v2.ranked_results(
 match_id uuid primary key references mushiverse_ranked_v2.matches(id),
 season date not null,a uuid not null references auth.users(id),b uuid not null references auth.users(id),
 winner uuid not null references auth.users(id),finish_reason text not null check(finish_reason in('ko','disconnect')),
 hp_a int not null check(hp_a>=0),hp_b int not null check(hp_b>=0),
 finished_at timestamptz not null, day_jst date not null, rated boolean not null,
 delta_a int not null,delta_b int not null, check(a<>b),check(winner in(a,b)),check(delta_a+delta_b=0),
 check(rated or (delta_a=0 and delta_b=0)),
 check(finish_reason<>'ko' or ((winner=a and hp_a>0 and hp_b=0) or (winner=b and hp_b>0 and hp_a=0))));
create index ranked_results_a on mushiverse_ranked_v2.ranked_results(a,finished_at desc);
create index ranked_results_b on mushiverse_ranked_v2.ranked_results(b,finished_at desc);
-- Pending-only, unconnected to wallets; no public claim/grant or issuance in this phase.
create table mushiverse_ranked_v2.season_reward_ledger(
 season date not null,user_id uuid not null references auth.users(id),
 rank_tier text not null,frame_code text,bonus_free_coins int not null default 0 check(bonus_free_coins>=0),
 reward_status text not null default 'pending' check(reward_status='pending'),primary key(season,user_id));

alter table mushiverse_ranked_v2.config enable row level security;
alter table mushiverse_ranked_v2.verified_country enable row level security;
alter table mushiverse_ranked_v2.season_ratings enable row level security;
alter table mushiverse_ranked_v2.matches enable row level security;
alter table mushiverse_ranked_v2.reservations enable row level security;
alter table mushiverse_ranked_v2.pair_daily enable row level security;
alter table mushiverse_ranked_v2.ranked_results enable row level security;
alter table mushiverse_ranked_v2.season_reward_ledger enable row level security;
revoke all on all tables in schema mushiverse_ranked_v2 from public,anon,authenticated,service_role;
create function mushiverse_ranked_v2.season_of(t timestamptz) returns date
 language sql immutable security invoker set search_path='' as $$
 select date_trunc('month',t at time zone 'Asia/Tokyo')::date $$;
create function mushiverse_ranked_v2.reserved(p uuid,t timestamptz) returns boolean
 language sql stable security invoker set search_path='' as $$
 select exists(select 1 from mushiverse_ranked_v2.reservations r where r.user_id=p and
  (r.state='playing' or(r.lease_until>t and(r.state='paired' or r.season=mushiverse_ranked_v2.season_of(t))))) $$;
-- Shared lock across phase1 lobby and friend/legacy. Preserve the existing owned checks.
-- Rename existing occupied function by OID; replace name with a compatibility wrapper.
alter function mushiverse_online_v2.occupied(uuid,timestamptz) rename to occupied_nonranked;
create function mushiverse_online_v2.occupied(p uuid,t timestamptz) returns boolean
 language sql stable security invoker set search_path='' as $$
 select mushiverse_online_v2.occupied_nonranked(p,t) or mushiverse_ranked_v2.reserved(p,t) $$;
-- Hard exclusion guards also protect if future phase2 rewrites occupied().
create function mushiverse_ranked_v2.guard_online_active() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin perform pg_advisory_xact_lock(726061,1);
 if mushiverse_ranked_v2.reserved(new.user_id,clock_timestamp()) then raise exception 'ALREADY_IN_BATTLE';end if;return new;end $$;
create trigger ranked_guard_online before insert or update of user_id,room_id,state on mushiverse_online_v2.battle_active_players
 for each row execute function mushiverse_ranked_v2.guard_online_active();
create function mushiverse_ranked_v2.guard_friend() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin perform pg_advisory_xact_lock(726061,1);
 if new.phase in('invited','init','playing') and
 (mushiverse_ranked_v2.reserved(new.a,clock_timestamp()) or mushiverse_ranked_v2.reserved(new.b,clock_timestamp()))
 then raise exception 'ALREADY_IN_BATTLE';end if;return new;end $$;
create trigger ranked_guard_friend before insert or update of phase,a,b on mushiverse_friend_duel.matches
 for each row execute function mushiverse_ranked_v2.guard_friend();
create function mushiverse_ranked_v2.sweep(t timestamptz) returns void
 language plpgsql security invoker set search_path='' as $$
 begin
 update mushiverse_ranked_v2.matches set status='cancelled' where status='reserved' and reservation_end<=t;
 delete from mushiverse_ranked_v2.reservations r where
 (r.state='queued' and(r.lease_until<=t or r.season<>mushiverse_ranked_v2.season_of(t) or not mushiverse_friends.eligible(r.user_id)))
 or(r.state='paired' and exists(select 1 from mushiverse_ranked_v2.matches m where m.id=r.match_id and m.status='cancelled'));
 end $$;
create function mushiverse_ranked_v2.active_count(t timestamptz) returns bigint
 language sql stable security invoker set search_path='' as $$
 select (select count(*) from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing') and (expires_at>t or status='playing'))
 +(select count(*) from mushiverse_friend_duel.matches m where m.phase='init' or(m.phase='invited' and m.deadline>t)
 or(m.phase='playing' and(m.deadline>t or(m.a_hand is not null and m.b_hand is not null))))
 +(select count(*) from mushiverse_ranked_v2.matches where status='playing' or(status='reserved' and reservation_end>t)) $$;
-- Combined admission count; no extra wait/match can slip in from private while rank is active.
create function mushiverse_ranked_v2.guard_room_capacity() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare cap int;
 begin
 perform pg_advisory_xact_lock(726061,1);
 if exists(select 1 from mushiverse_ranked_v2.matches m where m.status='playing' or (m.status='reserved' and m.reservation_end>clock_timestamp())) then
 select max_active_matches into cap from mushiverse_online_v2.battle_system_config where id=1;
 if cap is null or mushiverse_ranked_v2.active_count(clock_timestamp())>=cap then raise exception 'SERVICE_BUSY';end if;
 end if; return new; end $$;
create trigger ranked_guard_room_capacity before insert on mushiverse_online_v2.battle_rooms
 for each row execute function mushiverse_ranked_v2.guard_room_capacity();

-- Fair window: both players' waiting time determines the radius. 150 Elo initially,
-- +50 per 30s, max 300. Values are candidates, not final product balancing.
create function mushiverse_ranked_v2.radius(joined timestamptz,t timestamptz) returns int
 language sql immutable security invoker set search_path='' as $$
 select least(300,150+50*greatest(0,floor(extract(epoch from(t-joined))/30)::int)) $$;
create function mushiverse_ranked_v2.try_pair(u uuid,t timestamptz,cap int) returns void
 language plpgsql security invoker set search_path='' as $$
 declare r mushiverse_ranked_v2.reservations%rowtype;q mushiverse_ranked_v2.reservations%rowtype;
 own int; c jsonb; other_card jsonb; mid uuid;until_time timestamptz:=t+interval '30 seconds';
 begin
 select * into r from mushiverse_ranked_v2.reservations where user_id=u and state='queued';
 if not found or mushiverse_ranked_v2.active_count(t)>=cap then return;end if;
 c:=mushiverse_friend_duel.owned(u,(r.card->>'card_id')::int);
 if c is null or mushiverse_online_v2.occupied_nonranked(u,t) then
 delete from mushiverse_ranked_v2.reservations where user_id=u;return;end if;
 select rating into own from mushiverse_ranked_v2.season_ratings where season=r.season and user_id=u;
 -- Global lock makes this bounded scan atomic; queue <=200. Do not pair blocked accounts.
 for q in select p.* from mushiverse_ranked_v2.reservations p
 join mushiverse_ranked_v2.season_ratings sr on(sr.season=p.season and sr.user_id=p.user_id)
 where p.state='queued' and p.season=r.season and p.user_id<>u and p.lease_until>t
 and abs(sr.rating-own)<=least(mushiverse_ranked_v2.radius(r.joined_at,t),mushiverse_ranked_v2.radius(p.joined_at,t))
 and not exists(select 1 from mushiverse_friends.blocks b where(b.blocker=u and b.blocked=p.user_id) or(b.blocker=p.user_id and b.blocked=u))
 order by abs(sr.rating-own),p.joined_at,p.user_id limit 200
 loop
 if not mushiverse_friends.eligible(q.user_id) or mushiverse_online_v2.occupied_nonranked(q.user_id,t) then continue;end if;
 other_card:=mushiverse_friend_duel.owned(q.user_id,(q.card->>'card_id')::int);
 if other_card is null then delete from mushiverse_ranked_v2.reservations where user_id=q.user_id;continue;end if;
 insert into mushiverse_ranked_v2.matches(season,a,b,a_card,b_card,reservation_end)
 values(r.season,u,q.user_id,c,other_card,until_time) returning id into mid;
 update mushiverse_ranked_v2.reservations set state='paired',match_id=mid,lease_until=until_time,
 card=case when user_id=u then c else other_card end where user_id in(u,q.user_id);
 return;
 end loop;
 end $$;

-- Public API only derives caller and card ID. This is a reservation, NOT a playable battle.
create function public.ranked_lobby_v2(p_action text,p_card int default null) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare u uuid:=auth.uid();t timestamptz;s date;cfg mushiverse_online_v2.battle_system_config%rowtype;
 r mushiverse_ranked_v2.reservations%rowtype;c jsonb;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if p_action is null or p_action not in('enqueue','state','cancel') or(p_action<>'enqueue' and p_card is not null) then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_catalog.pg_advisory_xact_lock(726061,1);t:=pg_catalog.clock_timestamp();s:=mushiverse_ranked_v2.season_of(t);
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 select * into cfg from mushiverse_online_v2.battle_system_config where id=1;
 if not found then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 perform mushiverse_ranked_v2.sweep(t);
 select * into r from mushiverse_ranked_v2.reservations where user_id=u;
 if p_action='cancel' then
 if not found then return jsonb_build_object('ok',true,'state',null);end if;
 if r.state='playing' then return '{"ok":false,"reason":"MATCH_ALREADY_STARTED"}';end if;
 if r.state='queued' then delete from mushiverse_ranked_v2.reservations where user_id=u;
 else update mushiverse_ranked_v2.matches set status='cancelled' where id=r.match_id and status='reserved';
 delete from mushiverse_ranked_v2.reservations where match_id=r.match_id;end if;
 return jsonb_build_object('ok',true,'state',null);
 end if;
 if p_action='enqueue' then
 if found or mushiverse_online_v2.occupied_nonranked(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
 c:=mushiverse_friend_duel.owned(u,p_card);
 if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
 if mushiverse_ranked_v2.active_count(t)>=cfg.max_active_matches or
 (select count(*) from mushiverse_ranked_v2.reservations where state='queued')>=cfg.max_queue_size then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
 insert into mushiverse_ranked_v2.season_ratings(season,user_id,country_code) values(s,u,
 (select country_code from mushiverse_ranked_v2.verified_country where user_id=u)) on conflict(season,user_id) do nothing;
 insert into mushiverse_ranked_v2.reservations(user_id,season,card,state,joined_at,lease_until)
 values(u,s,c,'queued',t,t+interval '2 minutes');
 end if;
 perform mushiverse_ranked_v2.try_pair(u,t,cfg.max_active_matches);
 select * into r from mushiverse_ranked_v2.reservations where user_id=u;
 if not found then return jsonb_build_object('ok',true,'state',null,'serverNow',t);end if;
 return jsonb_build_object('ok',true,'state',r.state,'season',r.season,'matchId',r.match_id,'expiresAt',r.lease_until,
 'yourCard',r.card,'serverNow',t,'rating',(select rating from mushiverse_ranked_v2.season_ratings where season=r.season and user_id=u));
 end $$;

-- FUTURE trusted combat bridge only: internal owner function, no public/service RPC/grants.
-- Engine must prove its authoritative terminal result after exact reserved participants/card
-- identity; this stage contains no client-driven finish or start adapter.
create function mushiverse_ranked_v2.accept_terminal(p_match uuid,p_winner uuid,p_reason text,p_hp_a int,p_hp_b int)
 returns jsonb language plpgsql security invoker set search_path='' as $$
 declare m mushiverse_ranked_v2.matches%rowtype; d date;t timestamptz;
 lo_uid uuid;hi_uid uuid;ap int;ra int;rb int;da int:=0;rated boolean:=false;
 begin
 perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();d:=(t at time zone 'Asia/Tokyo')::date;
 select * into m from mushiverse_ranked_v2.matches where id=p_match for update;
 if not found then return '{"ok":false,"reason":"MATCH_UNAVAILABLE"}';end if;
 if m.status='finished' and m.rating_applied then
 return jsonb_build_object('ok',true,'replayed',true,'rated',(select rr.rated from mushiverse_ranked_v2.ranked_results rr where rr.match_id=p_match));end if;
 if m.status<>'playing' or m.rating_applied or m.started_at is null or m.started_at>t or
 p_winner is null or p_winner not in(m.a,m.b) or p_reason is null or p_reason not in('ko','disconnect') or
 p_hp_a is null or p_hp_b is null or least(p_hp_a,p_hp_b)<0 or
 (p_reason='disconnect' and least(p_hp_a,p_hp_b)=0) or
 (p_reason='ko' and not((p_winner=m.a and p_hp_a>0 and p_hp_b=0)or(p_winner=m.b and p_hp_b>0 and p_hp_a=0)))
 then return '{"ok":false,"reason":"INVALID_TERMINAL"}';end if;
 if (select count(*) from mushiverse_ranked_v2.reservations where match_id=m.id and state='playing' and user_id in(m.a,m.b))<>2
 then return '{"ok":false,"reason":"INVALID_TERMINAL"}';end if;
 lo_uid:=least(m.a,m.b);hi_uid:=greatest(m.a,m.b);
 -- Count incident day (JST), canonical unordered pair, capped by CHECK+atomic update.
 insert into mushiverse_ranked_v2.pair_daily(day_jst,lo,hi,applied_count) values(d,lo_uid,hi_uid,1)
 on conflict(day_jst,lo,hi) do update set applied_count=mushiverse_ranked_v2.pair_daily.applied_count+1
 where mushiverse_ranked_v2.pair_daily.applied_count<3 returning applied_count into ap;
 if found then
 select rating into ra from mushiverse_ranked_v2.season_ratings where season=m.season and user_id=m.a for update;
 select rating into rb from mushiverse_ranked_v2.season_ratings where season=m.season and user_id=m.b for update;
 -- K32; symmetric integer delta keeps total rating unchanged. Clamp no negative rating.
 da:=round(32*(case when p_winner=m.a then 1::numeric else 0::numeric end
 -1/(1+power(10::numeric,greatest(-20::numeric,least(20::numeric,(rb-ra)::numeric/400))))))::int;
 da:=greatest(-ra,-(1000000-rb),least(rb,1000000-ra,da));rated:=true;
 end if;
 update mushiverse_ranked_v2.season_ratings set
 rating=rating+case when user_id=m.a then da else -da end,
 rated_played=rated_played+case when rated then 1 else 0 end,total_played=total_played+1
 where season=m.season and user_id in(m.a,m.b);
 insert into mushiverse_ranked_v2.ranked_results(match_id,season,a,b,winner,finish_reason,hp_a,hp_b,finished_at,day_jst,rated,delta_a,delta_b)
 values(p_match,m.season,m.a,m.b,p_winner,p_reason,p_hp_a,p_hp_b,t,d,rated,da,-da);
 update mushiverse_ranked_v2.matches set status='finished',finished_at=t,rating_applied=true where id=p_match;
 delete from mushiverse_ranked_v2.reservations where match_id=p_match;
 return jsonb_build_object('ok',true,'replayed',false,'rated',rated,'deltaA',da,'deltaB',-da);
 end $$;

-- Leaderboard uses opaque per-season aliases only. Country derives from operator-verified
-- source (not GPS, request country or user_metadata); absent domestic source fails closed.
create function public.ranked_read_v2(p_scope text,p_limit int default 30) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare u uuid:=auth.uid();s date:=mushiverse_ranked_v2.season_of(clock_timestamp()); c text;rows jsonb;own jsonb;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_scope is null or p_scope not in('world','domestic','history') or p_limit is null or p_limit<1 or p_limit>100 then return '{"ok":false,"reason":"INVALID"}';end if;
 if p_scope='history' then
 select coalesce(jsonb_agg(z.payload order by z.finished_at desc),'[]'::jsonb) into rows from(
 select x.finished_at,jsonb_build_object('matchId',x.match_id,'season',x.season,'opponent',o.public_alias,
 'win',x.winner=u,'rated',x.rated,'delta',case when x.a=u then x.delta_a else x.delta_b end,
 'reason',x.finish_reason,'finishedAt',x.finished_at) payload
 from mushiverse_ranked_v2.ranked_results x join mushiverse_ranked_v2.season_ratings o
 on(o.season=x.season and o.user_id=case when x.a=u then x.b else x.a end)
 where x.a=u or x.b=u order by x.finished_at desc,x.match_id limit p_limit) z;
 return jsonb_build_object('ok',true,'history',rows);
 end if;
 if p_scope='domestic' then
 select country_code into c from mushiverse_ranked_v2.verified_country where user_id=u;
 if c is null then return '{"ok":false,"reason":"COUNTRY_UNAVAILABLE"}';end if;end if;
 with eligible as(
 select user_id,public_alias,rating,rated_played,rank() over(order by rating desc) placement
 from mushiverse_ranked_v2.season_ratings r where r.season=s and r.rated_played>0
 and (p_scope='world' or r.country_code=c) and mushiverse_friends.eligible(r.user_id)),
 visible as(select * from eligible e where not exists(select 1 from mushiverse_friends.blocks b where(b.blocker=u and b.blocked=e.user_id) or(b.blocker=e.user_id and b.blocked=u))),
 limited as(select * from visible order by placement,public_alias limit p_limit)
 select (select coalesce(jsonb_agg(jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played)
 order by placement,public_alias),'[]'::jsonb) from limited),
 (select jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played) from eligible where user_id=u)
 into rows,own;
 return jsonb_build_object('ok',true,'season',s,'rows',rows,'own',own);
 end $$;
revoke all on all functions in schema mushiverse_ranked_v2 from public,anon,authenticated,service_role;
revoke all on function mushiverse_online_v2.occupied(uuid,timestamptz) from public,anon,authenticated,service_role;
revoke all on function public.ranked_lobby_v2(text,int),public.ranked_read_v2(text,int) from public,anon,authenticated,service_role;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/online_ranked_combat_v2.sql
-- V2 ranked-combat integration candidate only. Apply after private phase2 and ranked foundation.
-- The core body below is exactly private phase2 (93eea4c) with mode/gate checks.
-- Room IDs for ranked combat equal the already reserved ranked match ID; no private code route.

alter table mushiverse_online_v2.battle_rooms add column mode text not null default 'private' check(mode in('private','ranked'));
alter table mushiverse_ranked_v2.config add column combat_enabled boolean not null default false;
-- A ranked match has one rank reservation record and one combat room with the same ID.
-- Count it only once across caps. Keep existing private/friend/legacy capacity.
create or replace function mushiverse_ranked_v2.active_count(t timestamptz) returns bigint
 language sql stable security invoker set search_path='' as $$
 select (select count(*) from mushiverse_online_v2.battle_rooms where mode='private' and status in('waiting','ready','playing') and expires_at>t)
 +(select count(*) from mushiverse_friend_duel.matches m where m.phase='init' or(m.phase='invited' and m.deadline>t)
 or(m.phase='playing' and(m.deadline>t or(m.a_hand is not null and m.b_hand is not null))))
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
-- OFF bundle: caller grant intentionally omitted until independently approved.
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
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/online_ranked_access_v2.sql
-- Rank-only read admission contract for isolated UI, after ranked combat.

-- Extra storage defense: a ranked combat room can never enter private wait-code search.
alter table mushiverse_online_v2.battle_rooms add constraint ranked_never_wait_code check(mode='private' or status<>'waiting');
create or replace function public.ranked_lobby_v2(p_action text,p_card int default null) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare u uuid:=auth.uid();t timestamptz;s date;cfg mushiverse_online_v2.battle_system_config%rowtype;
 r mushiverse_ranked_v2.reservations%rowtype;c jsonb;available boolean;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if p_action is null or p_action not in('enqueue','state','cancel','capabilities','cards') or(p_action<>'enqueue' and p_card is not null) then return '{"ok":false,"reason":"INVALID"}';end if;
 if p_action in('capabilities','cards') then
  t:=pg_catalog.clock_timestamp();
  available:=exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled and combat_enabled);
  if p_action='capabilities' then return jsonb_build_object('ok',true,'available',available,'serverNow',t);end if;
  if not available then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
  return jsonb_build_object('ok',true,'serverNow',t,'cards',coalesce((select jsonb_agg(cards.proof order by (cards.proof->>'card_id')::integer) from
   (select jsonb_build_object('card_id',(item->>'card_id')::integer,'copies',least(count(*),100),
    'rarity',(array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]) proof
    from (select results from public.gacha_earned_draws where user_id=u union all select results from public.gacha_paid_draws where user_id=u) receipts
    cross join lateral jsonb_array_elements(receipts.results) item
    where item->>'card_id' in (select generate_series(1,100)::text) and jsonb_typeof(item->'card_id')='number' and item->>'rarity' in ('N','R','SR','SSR')
    group by item->>'card_id') cards),'[]'::jsonb));
 end if;
 perform pg_catalog.pg_advisory_xact_lock(726061,1);t:=pg_catalog.clock_timestamp();s:=mushiverse_ranked_v2.season_of(t);
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 select * into cfg from mushiverse_online_v2.battle_system_config where id=1;
 if not found then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 perform mushiverse_ranked_v2.sweep(t);
 select * into r from mushiverse_ranked_v2.reservations where user_id=u;
 if p_action='cancel' then
 if not found then return jsonb_build_object('ok',true,'state',null);end if;
 if r.state='playing' then return '{"ok":false,"reason":"MATCH_ALREADY_STARTED"}';end if;
 if r.state='queued' then delete from mushiverse_ranked_v2.reservations where user_id=u;
 else update mushiverse_ranked_v2.matches set status='cancelled' where id=r.match_id and status='reserved';
 delete from mushiverse_ranked_v2.reservations where match_id=r.match_id;end if;
 return jsonb_build_object('ok',true,'state',null);
 end if;
 if p_action='enqueue' then
 if found or mushiverse_online_v2.occupied_nonranked(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
 c:=mushiverse_friend_duel.owned(u,p_card);
 if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
 if mushiverse_ranked_v2.active_count(t)>=cfg.max_active_matches or
 (select count(*) from mushiverse_ranked_v2.reservations where state='queued')>=cfg.max_queue_size then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
 insert into mushiverse_ranked_v2.season_ratings(season,user_id,country_code) values(s,u,
 (select country_code from mushiverse_ranked_v2.verified_country where user_id=u)) on conflict(season,user_id) do nothing;
 insert into mushiverse_ranked_v2.reservations(user_id,season,card,state,joined_at,lease_until)
 values(u,s,c,'queued',t,t+interval '2 minutes');
 end if;
 perform mushiverse_ranked_v2.try_pair(u,t,cfg.max_active_matches);
 select * into r from mushiverse_ranked_v2.reservations where user_id=u;
 if not found then return jsonb_build_object('ok',true,'state',null,'serverNow',t);end if;
 return jsonb_build_object('ok',true,'state',r.state,'season',r.season,'matchId',r.match_id,'expiresAt',r.lease_until,
 'yourCard',r.card,'serverNow',t,'rating',(select rating from mushiverse_ranked_v2.season_ratings where season=r.season and user_id=u));
 end $$;


revoke all on function public.ranked_lobby_v2(text,int) from public,anon,authenticated,service_role;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/online_ranked_privacy_v2.sql
-- Online V2 ranking privacy + pending ledger display, candidate only, after ranked combat.

create table mushiverse_ranked_v2.visibility(
 user_id uuid primary key references auth.users(id) on delete cascade,
 share_world boolean not null default false,share_domestic boolean not null default false,
 updated_at timestamptz not null default clock_timestamp());
alter table mushiverse_ranked_v2.visibility enable row level security;
revoke all on mushiverse_ranked_v2.visibility from public,anon,authenticated,service_role;
-- Explicit, independent yes/no choices; no country/name/location/email argument.
create function public.ranked_visibility_v2(p_action text,p_share_world boolean default null,p_share_domestic boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();v mushiverse_ranked_v2.visibility%rowtype;has_country boolean;rotate_alias boolean;
begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_action is null or p_action not in('state','set') or
 (p_action='state' and(p_share_world is not null or p_share_domestic is not null)) or
 (p_action='set' and(p_share_world is null or p_share_domestic is null)) then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_advisory_xact_lock(726061,1);
 has_country:=exists(select 1 from mushiverse_ranked_v2.verified_country where user_id=u);
 select * into v from mushiverse_ranked_v2.visibility where user_id=u;
 if p_action='set' then
 if p_share_domestic and not has_country then return '{"ok":false,"reason":"COUNTRY_UNAVAILABLE"}';end if;
 rotate_alias:=(coalesce(v.share_world,false) and not p_share_world) or(coalesce(v.share_domestic,false) and not p_share_domestic);
 insert into mushiverse_ranked_v2.visibility(user_id,share_world,share_domestic) values(u,p_share_world,p_share_domestic)
 on conflict(user_id) do update set share_world=excluded.share_world,share_domestic=excluded.share_domestic,updated_at=clock_timestamp()
 returning * into v;
 -- Withdrawal never deletes rating/history. Rotate current opaque alias to break public cross-scope correlation.
 if rotate_alias then update mushiverse_ranked_v2.season_ratings set public_alias=gen_random_uuid()
 where season=mushiverse_ranked_v2.season_of(clock_timestamp()) and user_id=u;end if;
 end if;
 return jsonb_build_object('ok',true,'shareWorld',coalesce(v.share_world,false),'shareDomestic',coalesce(v.share_domestic,false),
 'verifiedCountryAvailable',has_country);
end $$;
create function mushiverse_ranked_v2.day_of(t timestamptz) returns date
 language sql immutable security invoker set search_path='' as $$select (t at time zone 'Asia/Tokyo')::date$$;
create or replace function mushiverse_ranked_v2.accept_terminal(p_match uuid,p_winner uuid,p_reason text,p_hp_a int,p_hp_b int)
 returns jsonb language plpgsql security invoker set search_path='' as $$
 declare m mushiverse_ranked_v2.matches%rowtype; d date;t timestamptz;
 lo_uid uuid;hi_uid uuid;ap int;ra int;rb int;da int:=0;rated boolean:=false;
 begin
 perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();d:=mushiverse_ranked_v2.day_of(t);
 select * into m from mushiverse_ranked_v2.matches where id=p_match for update;
 if not found then return '{"ok":false,"reason":"MATCH_UNAVAILABLE"}';end if;
 if m.status='finished' and m.rating_applied then
 return jsonb_build_object('ok',true,'replayed',true,'rated',(select rr.rated from mushiverse_ranked_v2.ranked_results rr where rr.match_id=p_match));end if;
 if m.status<>'playing' or m.rating_applied or m.started_at is null or m.started_at>t or
 p_winner is null or p_winner not in(m.a,m.b) or p_reason is null or p_reason not in('ko','disconnect') or
 p_hp_a is null or p_hp_b is null or least(p_hp_a,p_hp_b)<0 or
 (p_reason='disconnect' and least(p_hp_a,p_hp_b)=0) or
 (p_reason='ko' and not((p_winner=m.a and p_hp_a>0 and p_hp_b=0)or(p_winner=m.b and p_hp_b>0 and p_hp_a=0)))
 then return '{"ok":false,"reason":"INVALID_TERMINAL"}';end if;
 if (select count(*) from mushiverse_ranked_v2.reservations where match_id=m.id and state='playing' and user_id in(m.a,m.b))<>2
 then return '{"ok":false,"reason":"INVALID_TERMINAL"}';end if;
 lo_uid:=least(m.a,m.b);hi_uid:=greatest(m.a,m.b);
 -- Count incident day (JST), canonical unordered pair, capped by CHECK+atomic update.
 insert into mushiverse_ranked_v2.pair_daily(day_jst,lo,hi,applied_count) values(d,lo_uid,hi_uid,1)
 on conflict(day_jst,lo,hi) do update set applied_count=mushiverse_ranked_v2.pair_daily.applied_count+1
 where mushiverse_ranked_v2.pair_daily.applied_count<3 returning applied_count into ap;
 if found then
 select rating into ra from mushiverse_ranked_v2.season_ratings where season=m.season and user_id=m.a for update;
 select rating into rb from mushiverse_ranked_v2.season_ratings where season=m.season and user_id=m.b for update;
 -- K32; symmetric integer delta keeps total rating unchanged. Clamp no negative rating.
 da:=round(32*(case when p_winner=m.a then 1::numeric else 0::numeric end
 -1/(1+power(10::numeric,greatest(-20::numeric,least(20::numeric,(rb-ra)::numeric/400))))))::int;
 da:=greatest(-ra,-(1000000-rb),least(rb,1000000-ra,da));rated:=true;
 end if;
 update mushiverse_ranked_v2.season_ratings set
 rating=rating+case when user_id=m.a then da else -da end,
 rated_played=rated_played+case when rated then 1 else 0 end,total_played=total_played+1
 where season=m.season and user_id in(m.a,m.b);
 insert into mushiverse_ranked_v2.ranked_results(match_id,season,a,b,winner,finish_reason,hp_a,hp_b,finished_at,day_jst,rated,delta_a,delta_b)
 values(p_match,m.season,m.a,m.b,p_winner,p_reason,p_hp_a,p_hp_b,t,d,rated,da,-da);
 update mushiverse_ranked_v2.matches set status='finished',finished_at=t,rating_applied=true where id=p_match;
 delete from mushiverse_ranked_v2.reservations where match_id=p_match;
 return jsonb_build_object('ok',true,'replayed',false,'rated',rated,'deltaA',da,'deltaB',-da);
 end $$;


create or replace function public.ranked_read_v2(p_scope text,p_limit int default 30) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare u uuid:=auth.uid();s date:=mushiverse_ranked_v2.season_of(clock_timestamp()); c text;rows jsonb;own jsonb;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_scope is null or p_scope not in('world','domestic','history','season_rewards') or p_limit is null or p_limit<1 or p_limit>100 then return '{"ok":false,"reason":"INVALID"}';end if;
 if p_scope='season_rewards' then
 select coalesce(jsonb_agg(z.payload order by z.season desc),'[]'::jsonb) into rows from(
 select sr.season,jsonb_build_object('season',sr.season,'rankTier',sr.rank_tier,'frameCode',sr.frame_code,'bonusFreeCoins',sr.bonus_free_coins,'status','pending') payload
 from mushiverse_ranked_v2.season_reward_ledger sr where sr.user_id=u order by sr.season desc limit p_limit) z;
 return jsonb_build_object('ok',true,'rewards',rows);
 end if;
 if p_scope='history' then
 select coalesce(jsonb_agg(z.payload order by z.finished_at desc),'[]'::jsonb) into rows from(
 select x.finished_at,jsonb_build_object('matchId',x.match_id,'season',x.season,'opponent','anonymous',
 'win',x.winner=u,'rated',x.rated,'delta',case when x.a=u then x.delta_a else x.delta_b end,
 'reason',x.finish_reason,'finishedAt',x.finished_at) payload
 from mushiverse_ranked_v2.ranked_results x
 where x.a=u or x.b=u order by x.finished_at desc,x.match_id limit p_limit) z;
 return jsonb_build_object('ok',true,'history',rows);
 end if;
 if p_scope='domestic' then
 select country_code into c from mushiverse_ranked_v2.verified_country where user_id=u;
 if c is null then return '{"ok":false,"reason":"COUNTRY_UNAVAILABLE"}';end if;end if;
 with eligible as(
 select r.user_id,r.public_alias,r.rating,r.rated_played,rank() over(order by r.rating desc) placement
 from mushiverse_ranked_v2.season_ratings r join mushiverse_ranked_v2.visibility v on v.user_id=r.user_id
 where r.season=s and r.rated_played>0 and mushiverse_friends.eligible(r.user_id)
 and ((p_scope='world' and v.share_world) or (p_scope='domestic' and v.share_domestic and r.country_code=c
 and exists(select 1 from mushiverse_ranked_v2.verified_country vc where vc.user_id=r.user_id and vc.country_code=c)))),
 visible as(select * from eligible e where not exists(select 1 from mushiverse_friends.blocks b where(b.blocker=u and b.blocked=e.user_id) or(b.blocker=e.user_id and b.blocked=u))),
 limited as(select * from visible order by placement,public_alias limit p_limit)
 select (select coalesce(jsonb_agg(jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played)
 order by placement,public_alias),'[]'::jsonb) from limited),
 (select jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played,'published',true) from eligible where user_id=u)
 into rows,own;
 if own is null then select jsonb_build_object('rank',null,'alias',null,'rating',r.rating,'ratedPlayed',r.rated_played,'published',false)
 into own from mushiverse_ranked_v2.season_ratings r where r.season=s and r.user_id=u;end if;
 return jsonb_build_object('ok',true,'season',s,'rows',rows,'own',own);
 end $$;

revoke all on function mushiverse_ranked_v2.day_of(timestamptz),mushiverse_ranked_v2.accept_terminal(uuid,uuid,text,int,int) from public,anon,authenticated,service_role;
revoke all on function public.ranked_visibility_v2(text,boolean,boolean),public.ranked_read_v2(text,int) from public,anon,authenticated,service_role;
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Source supabase/candidates/social_friends_referral_v2.sql
-- 06 specification, 2026-12-27. ISOLATED CANDIDATE ONLY; never auto migrate.
-- Requires online private + ranked V2 candidates. No wallet/IAP/follow/auth changes.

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
-- OFF bundle: caller grant intentionally omitted until independently approved.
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
-- OFF bundle: caller grant intentionally omitted until independently approved.

-- Revoke all access explicitly even if Supabase default privileges change.
-- Public API remains non-callable, including service_role. No feature release is implied.
do $off$
declare r record; schema_name text; caller text; f_name text; num int;
begin
 foreach schema_name in array array['mushiverse_friends','mushiverse_friend_duel','mushiverse_online_v2','mushiverse_ranked_v2','mushiverse_social_v2'] loop
  execute format('revoke all on schema %I from public,anon,authenticated,service_role',schema_name);
  execute format('revoke all on all tables in schema %I from public,anon,authenticated,service_role',schema_name);
  execute format('revoke all on all sequences in schema %I from public,anon,authenticated,service_role',schema_name);
  execute format('revoke all on all functions in schema %I from public,anon,authenticated,service_role',schema_name);
 end loop;
 select count(*) into num from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname=any(array['mutual_friends_v1','friend_duel_v1','battle_private_lobby_v2','battle_private_combat_v2','battle_ranked_combat_v2','ranked_lobby_v2','ranked_read_v2','ranked_rematch_v2','ranked_visibility_v2','get_social_overview','search_user_by_friend_code','send_friend_request','respond_friend_request','remove_friend','block_user','unblock_user','update_presence_visibility','invite_friend_to_battle','respond_battle_invite','request_friend_rematch','submit_invite_code','qualify_invite_reward']);
 if num<>22 then raise exception 'ONLINE_OFF_ASSERT public RPC inventory changed: %',num;end if;
 for r in select p.oid,n.nspname,p.proname,pg_catalog.pg_get_function_identity_arguments(p.oid) args
 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname=any(array['mutual_friends_v1','friend_duel_v1','battle_private_lobby_v2','battle_private_combat_v2','battle_ranked_combat_v2','ranked_lobby_v2','ranked_read_v2','ranked_rematch_v2','ranked_visibility_v2','get_social_overview','search_user_by_friend_code','send_friend_request','respond_friend_request','remove_friend','block_user','unblock_user','update_presence_visibility','invite_friend_to_battle','respond_battle_invite','request_friend_rematch','submit_invite_code','qualify_invite_reward']) loop
  execute format('revoke all on function %I.%I(%s) from public,anon,authenticated,service_role',r.nspname,r.proname,r.args);
  foreach caller in array array['anon','authenticated','service_role'] loop
   if pg_catalog.has_function_privilege(caller,r.oid,'EXECUTE') then raise exception 'ONLINE_OFF_ASSERT unexpected caller grant: %',r.proname;end if;
  end loop;
 end loop;
 if exists(select 1 from mushiverse_online_v2.battle_system_config where private_enabled or ranked_enabled or combat_enabled or passphrase_enabled)
 or exists(select 1 from mushiverse_ranked_v2.config where enabled or combat_enabled)
 or mushiverse_social_v2.enabled() or mushiverse_social_v2.referral_payout_enabled()
 then raise exception 'ONLINE_OFF_ASSERT enabled gate';end if;
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
            where n.nspname=any(array['mushiverse_friends','mushiverse_friend_duel','mushiverse_online_v2','mushiverse_ranked_v2','mushiverse_social_v2']) and c.relkind='r' and not c.relrowsecurity) then raise exception 'ONLINE_OFF_ASSERT RLS missing';end if;
 if pg_catalog.to_regclass('public.pvp_matches') is not null or pg_catalog.to_regclass('public.pvp_rounds') is not null then raise exception 'ONLINE_OFF_ASSERT unexpected legacy tables';end if;
end $off$;
commit;
