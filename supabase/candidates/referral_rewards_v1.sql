-- STAGED CANDIDATE ONLY: not in the automatic migrations directory.
-- Requires HMAC secret, privacy/retention approval and deployment review.
-- Newly installed candidate is disabled; activation requires deliberate DB-owner
-- approval AND the explicit Edge deployment flag (never part of this migration).
begin;
create schema mushiverse_referral;
revoke all on schema mushiverse_referral from public,anon,authenticated,service_role;
grant usage on schema mushiverse_referral to service_role;
create table mushiverse_referral.rollout(
 singleton boolean primary key check(singleton),
 enabled boolean not null default false
);
insert into mushiverse_referral.rollout(singleton) values(true);
-- Pseudonymous HMAC of verified email; no raw email or public identity data.
-- Keep subject on deletion for anti-abuse, remove account UUID. A separate
-- approved retention policy is required before rollout.
create table mushiverse_referral.identities(
 subject_hash text primary key check(subject_hash ~ '^[0-9a-f]{64}$'),
 user_id uuid unique references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create table mushiverse_referral.codes(
 code text primary key check(code ~ '^MV-[0-9A-F]{20}$'),
 subject_hash text unique not null references mushiverse_referral.identities(subject_hash),
 user_id uuid unique references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create table mushiverse_referral.claims(
 id uuid primary key default pg_catalog.gen_random_uuid(),
 inviter_subject text not null references mushiverse_referral.identities(subject_hash),
 invitee_subject text unique not null references mushiverse_referral.identities(subject_hash),
 inviter_user_id uuid references auth.users(id) on delete set null,
 invitee_user_id uuid unique references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 check(inviter_subject<>invitee_subject),
 check(inviter_user_id is null or invitee_user_id is null or inviter_user_id<>invitee_user_id)
);
create index referral_inviter_daily on mushiverse_referral.claims(inviter_subject,created_at);
create table mushiverse_referral.ledger(
 source_id uuid not null references mushiverse_referral.claims(id),
 event_type text not null check(event_type in ('referral_inviter','referral_invitee')),
 beneficiary_user_id uuid references auth.users(id) on delete set null,
 beneficiary_subject text not null references mushiverse_referral.identities(subject_hash),
 amount integer not null check(amount=50),
 created_at timestamptz not null default now(),
 primary key(source_id,event_type),
 unique(event_type,beneficiary_user_id,source_id)
);
create table mushiverse_referral.attempts(
 subject_hash text not null references mushiverse_referral.identities(subject_hash),
 hour_bucket timestamptz not null,
 attempts integer not null check(attempts between 1 and 8),
 primary key(subject_hash,hour_bucket)
);
alter table mushiverse_referral.rollout enable row level security;
alter table mushiverse_referral.identities enable row level security;
alter table mushiverse_referral.codes enable row level security;
alter table mushiverse_referral.claims enable row level security;
alter table mushiverse_referral.ledger enable row level security;
alter table mushiverse_referral.attempts enable row level security;
revoke all on all tables in schema mushiverse_referral from public,anon,authenticated,service_role;

-- Only the Edge service role can pass authenticated UID + email HMAC.
create function mushiverse_referral.run_v1(p_user_id uuid,p_action text,p_code text,p_open_at timestamptz,p_subject text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_subject text:=p_subject;
 v_prior_subject text;
 v_other text;
 v_other_user uuid;
 v_created timestamptz;
 v_existing mushiverse_referral.claims%rowtype;
 v_code text;
 v_claim uuid;
 v_lock bigint;
 v_hour timestamptz:=pg_catalog.date_trunc('hour',pg_catalog.now());
 v_attempt integer;
 v_day timestamptz:=(pg_catalog.date_trunc('day',pg_catalog.now() at time zone 'UTC') at time zone 'UTC');
begin
 if p_user_id is null or p_subject is null or p_subject !~ '^[0-9a-f]{64}$' or
    p_action is null or p_action not in ('status','get_code','claim') or
    (p_action<>'claim' and p_code is not null) or
    (p_action='claim' and (p_code is null or p_code !~ '^MV-[0-9A-F]{20}$')) then
  return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_request');
 end if;
 if not exists(select 1 from mushiverse_referral.rollout where singleton and enabled) or
    p_open_at is null or p_open_at>pg_catalog.now() then
  return pg_catalog.jsonb_build_object('ok',false,'reason','unavailable');
 end if;
 select created_at into v_created from auth.users
  where id=p_user_id and email_confirmed_at is not null and coalesce(is_anonymous,false)=false;
 if not found then return pg_catalog.jsonb_build_object('ok',false,'reason','verification_required'); end if;
 select subject_hash into v_prior_subject from mushiverse_referral.identities where user_id=p_user_id;
 if found and v_prior_subject<>v_subject then
   -- Do not create a second bonus identity after a verified email change.
   return pg_catalog.jsonb_build_object('ok',false,'reason','verification_changed');
 end if;
 if exists(select 1 from mushiverse_referral.identities where subject_hash=v_subject and user_id is distinct from p_user_id) then
   return pg_catalog.jsonb_build_object('ok',false,'reason','already_used_identity');
 end if;
 -- Status is read-only: no wallet, code or identity enrollment.
 if p_action='status' then
  select code into v_code from mushiverse_referral.codes where user_id=p_user_id and subject_hash=v_subject;
  return pg_catalog.jsonb_build_object('ok',true,'code',v_code,'eligible',v_created>=p_open_at
     and exists(select 1 from mushiverse_onboarding.partners p join mushiverse_onboarding.lesson_proof q on q.owner=p.owner
       where p.owner=p_user_id and p.stage in ('invite','home') and q.completed_turns=4)
     and not exists(select 1 from mushiverse_referral.claims where invitee_subject=v_subject or invitee_user_id=p_user_id),
     'claimed',exists(select 1 from mushiverse_referral.claims where invitee_user_id=p_user_id and invitee_subject=v_subject));
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('referral-subject:'||v_subject,0));
 -- Atomic exact-identity anti-abuse. Different confirmed emails cannot be
 -- proven to belong to different people; maintain conservative limits.
 insert into mushiverse_referral.identities(subject_hash,user_id) values(v_subject,p_user_id) on conflict do nothing;
 if not exists(select 1 from mushiverse_referral.identities where subject_hash=v_subject and user_id=p_user_id) then
   return pg_catalog.jsonb_build_object('ok',false,'reason','already_used_identity');
 end if;
 if p_action='get_code' then
   select code into v_code from mushiverse_referral.codes where user_id=p_user_id and subject_hash=v_subject;
   if v_code is null then
     if exists(select 1 from mushiverse_referral.codes where subject_hash=v_subject or user_id=p_user_id) then
       return pg_catalog.jsonb_build_object('ok',false,'reason','verification_changed');
     end if;
     for v_attempt in 1..3 loop
       begin
         v_code:='MV-'||pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text,'-',''),1,20));
         insert into mushiverse_referral.codes(code,subject_hash,user_id) values(v_code,v_subject,p_user_id);
         exit;
       exception when unique_violation then v_code:=null;
       end;
     end loop;
     if v_code is null then return pg_catalog.jsonb_build_object('ok',false,'reason','unavailable'); end if;
   end if;
   return pg_catalog.jsonb_build_object('ok',true,'code',v_code);
 end if;
 -- Receipt before new attempt; network repeats return the same outcome.
 select * into v_existing from mushiverse_referral.claims where invitee_subject=v_subject or invitee_user_id=p_user_id;
 if found then
   if v_existing.invitee_user_id=p_user_id and v_existing.invitee_subject=v_subject then
     return pg_catalog.jsonb_build_object('ok',true,'claimed',true,'replayed',true,'reward',50);
   end if;
   return pg_catalog.jsonb_build_object('ok',false,'reason','already_used_identity');
 end if;
 if v_created<p_open_at then return pg_catalog.jsonb_build_object('ok',false,'reason','new_account_only'); end if;
 -- Only a completed server lesson can unlock the new-user coin claim.
 -- Prior identical receipts above remain safely replayable.
 if not exists(select 1 from mushiverse_onboarding.partners p join mushiverse_onboarding.lesson_proof q on q.owner=p.owner
   where p.owner=p_user_id and p.stage in ('invite','home') and q.completed_turns=4) then
   return pg_catalog.jsonb_build_object('ok',false,'reason','tutorial_required');
 end if;
 -- Rejected-code attempts commit their limiter instead of throwing it away.
 insert into mushiverse_referral.attempts as attempts_row(subject_hash,hour_bucket,attempts) values(v_subject,v_hour,1)
 on conflict(subject_hash,hour_bucket) do update set attempts=attempts_row.attempts+1
 where attempts_row.attempts<8 returning attempts into v_attempt;
 if not found then return pg_catalog.jsonb_build_object('ok',false,'reason','rate_limited'); end if;
 select c.user_id,c.subject_hash into v_other_user,v_other
  from mushiverse_referral.codes c join mushiverse_referral.identities i on i.subject_hash=c.subject_hash and i.user_id=c.user_id
  join auth.users a on a.id=c.user_id and a.email_confirmed_at is not null and coalesce(a.is_anonymous,false)=false
  where c.code=p_code and c.user_id is not null;
 if not found then return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_code'); end if;
 if v_other_user=p_user_id or v_other=v_subject then
   return pg_catalog.jsonb_build_object('ok',false,'reason','self_referral');
 end if;
 -- Serialize cap for this inviter separately from subject locks.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('referral-inviter:'||v_other,0));
 if (select count(*) from mushiverse_referral.claims where inviter_subject=v_other and created_at>=v_day)>=10 then
   return pg_catalog.jsonb_build_object('ok',false,'reason','inviter_daily_limit');
 end if;
 -- Same transaction lock convention as existing draws/bonuses; sorted lock keys.
 for v_lock in select distinct pg_catalog.hashtextextended(uid::text,0) from pg_catalog.unnest(array[p_user_id,v_other_user]) uid order by 1 loop
   perform pg_catalog.pg_advisory_xact_lock(v_lock);
 end loop;
 perform 1 from mushiverse_referral.identities where subject_hash in(v_subject,v_other) order by subject_hash for share;
 if (select count(*) from mushiverse_referral.identities where
    ((subject_hash=v_subject and user_id=p_user_id) or (subject_hash=v_other and user_id=v_other_user)))<>2 then
   return pg_catalog.jsonb_build_object('ok',false,'reason','verification_required');
 end if;
 insert into mushiverse_referral.claims(inviter_subject,invitee_subject,inviter_user_id,invitee_user_id)
 values(v_other,v_subject,v_other_user,p_user_id) returning id into v_claim;
 insert into mushiverse_referral.ledger(source_id,event_type,beneficiary_user_id,beneficiary_subject,amount)
 values(v_claim,'referral_inviter',v_other_user,v_other,50),(v_claim,'referral_invitee',p_user_id,v_subject,50);
 -- Only existing earned/free wallet. No paid/IAP, card, draw or LR changes.
 insert into public.gacha_earned_wallets as wallet(user_id,balance) values(v_other_user,50),(p_user_id,50)
 on conflict(user_id) do update set balance=wallet.balance+excluded.balance;
 return pg_catalog.jsonb_build_object('ok',true,'claimed',true,'replayed',false,'reward',50);
end;
$$;
revoke all on function mushiverse_referral.run_v1(uuid,text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function mushiverse_referral.run_v1(uuid,text,text,timestamptz,text) to service_role;
create function public.referral_rewards_v1(p_user_id uuid,p_action text,p_code text,p_open_at timestamptz,p_subject text)
returns jsonb language sql security invoker set search_path='' as $$
 select mushiverse_referral.run_v1(p_user_id,p_action,p_code,p_open_at,p_subject);
$$;
revoke all on function public.referral_rewards_v1(uuid,text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.referral_rewards_v1(uuid,text,text,timestamptz,text) to service_role;
commit;
