-- Candidate only, not an automatic migration. No legacy follow or wallet changes.
begin;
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
grant execute on function public.mutual_friends_v1(uuid,text,text,uuid) to service_role;
commit;
