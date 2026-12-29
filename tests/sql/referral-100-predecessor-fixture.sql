\set ON_ERROR_STOP on
-- DISPOSABLE runner fixture only. No production credentials or identities.
do $$begin if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;end$$;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key,email text,created_at timestamptz not null,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create schema mushiverse_onboarding;
create table mushiverse_onboarding.partners(owner uuid primary key,stage text);
create table mushiverse_onboarding.lesson_proof(owner uuid primary key,completed_turns integer);
create schema mushiverse_social_v2;
create table mushiverse_social_v2.config(enabled boolean,payout boolean);
insert into mushiverse_social_v2.config values(false,false);
create function mushiverse_social_v2.enabled() returns boolean language sql as $$select enabled from mushiverse_social_v2.config$$;
create function mushiverse_social_v2.referral_payout_enabled() returns boolean language sql as $$select payout from mushiverse_social_v2.config$$;
create table mushiverse_social_v2.invite_reward_ledger(invitee_id uuid primary key);
create table public.gacha_earned_wallets(user_id uuid primary key references auth.users(id),balance bigint not null check(balance>=0),bonus_day int not null default 0,streak int not null default 0,last_claim date);
create table public.gacha_coin_wallets(user_id uuid primary key,balance bigint not null);
create table public.gacha_paid_draws(id text primary key,value jsonb);
create table public.gacha_earned_draws(id text primary key,value jsonb);
create table public.apple_purchase_claims(id text primary key,value jsonb);
create table public.apple_coin_pack_catalog(id text primary key,value jsonb);
create table public.albaseraph_inventory(id text primary key,remaining int);
insert into public.gacha_paid_draws values('paid', '{"card_id":2}');
insert into public.gacha_earned_draws values('earned', '{"card_id":1}');
insert into public.apple_purchase_claims values('purchase','{"coins":100}');
insert into public.apple_coin_pack_catalog select 'pack-'||i,jsonb_build_object('coins',i*100) from generate_series(1,7)i;
insert into public.albaseraph_inventory values('lr',3);
create function public.fixture_user(i int) returns uuid language sql immutable as $$select ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid$$;
create function public.fixture_subject(i int) returns text language sql immutable as $$select lpad(to_hex(i),64,'0')$$;
-- 1 inviter, 2 historical invitee, 3 old account after original cutoff,
-- 4-24 new; 24 unverified, 23 anonymous, 22 banned, 21 no proof, 20 social receipt.
insert into auth.users
select fixture_user(i),i||'@fixture.invalid',now()-case when i<=3 then interval '2 days' else interval '1 hour' end,
case when i=24 then null else now() end,i=23,case when i=22 then now()+interval '1 day' else null end from generate_series(1,24)i;
insert into mushiverse_onboarding.partners select fixture_user(i),'invite' from generate_series(1,24)i;
insert into mushiverse_onboarding.lesson_proof select fixture_user(i),case when i=21 then 3 else 4 end from generate_series(1,24)i;
insert into mushiverse_social_v2.invite_reward_ledger values(fixture_user(20));
insert into public.gacha_earned_wallets values(fixture_user(1),500,5,2,'2026-01-01'),(fixture_user(2),4,7,3,'2026-01-01'),(fixture_user(4),10,11,4,'2026-01-01'),(fixture_user(19),9223372036854775800,0,0,null);
insert into public.gacha_coin_wallets values(fixture_user(1),900),(fixture_user(2),55),(fixture_user(4),55);
create schema referral_fixture;
create function referral_fixture.protected() returns jsonb language sql stable as $$
select jsonb_build_object('auth',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from auth.users x),
'paid_wallet',(select md5(jsonb_agg(to_jsonb(x) order by user_id)::text) from public.gacha_coin_wallets x),
'paid_draw',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from public.gacha_paid_draws x),
'earned_draw',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from public.gacha_earned_draws x),
'purchase',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from public.apple_purchase_claims x),
'iap',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from public.apple_coin_pack_catalog x),
'lr',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from public.albaseraph_inventory x),
'partners',(select md5(jsonb_agg(to_jsonb(x) order by owner)::text) from mushiverse_onboarding.partners x),
'lesson',(select md5(jsonb_agg(to_jsonb(x) order by owner)::text) from mushiverse_onboarding.lesson_proof x),
'social',(select md5(jsonb_agg(to_jsonb(x) order by invitee_id)::text) from mushiverse_social_v2.invite_reward_ledger x))
$$;
create table referral_fixture.audit as select referral_fixture.protected() fingerprint;
-- Create exactly the predecessor schema then replace the candidate's old daily
-- function with the production-shaped monthly/banned-account variant.
\ir ../../supabase/candidates/referral_rewards_v1.sql
CREATE OR REPLACE FUNCTION mushiverse_referral.run_v1(p_user_id uuid, p_action text, p_code text, p_open_at timestamp with time zone, p_subject text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 v_month timestamptz:=(pg_catalog.date_trunc('month',pg_catalog.now() at time zone 'UTC') at time zone 'UTC');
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
  where id=p_user_id and email_confirmed_at is not null and coalesce(is_anonymous,false)=false
    and (banned_until is null or banned_until<=pg_catalog.now());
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
  and (a.banned_until is null or a.banned_until<=pg_catalog.now())
  where c.code=p_code and c.user_id is not null;
 if not found then return pg_catalog.jsonb_build_object('ok',false,'reason','invalid_code'); end if;
 if v_other_user=p_user_id or v_other=v_subject then
   return pg_catalog.jsonb_build_object('ok',false,'reason','self_referral');
 end if;
 -- Serialize cap for this inviter separately from subject locks.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('referral-inviter:'||v_other,0));
 if (select count(*) from mushiverse_referral.claims where inviter_subject=v_other and created_at>=v_month)>=10 then
   return pg_catalog.jsonb_build_object('ok',false,'reason','inviter_monthly_limit');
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
$function$
;
-- Create one old 50/50 receipt in fixture only before applying the new migration.
update mushiverse_referral.rollout set enabled=true where singleton;
do $$declare code text;r jsonb;begin
 code:=public.referral_rewards_v1(fixture_user(1),'get_code',null,now()-interval '3 days',fixture_subject(1))->>'code';
 r:=public.referral_rewards_v1(fixture_user(2),'claim',code,now()-interval '3 days',fixture_subject(2));
 if r->>'reward' is distinct from '50' then raise exception 'fixture historical claim %',r;end if;
end$$;
update mushiverse_referral.rollout set enabled=false where singleton;
create table referral_fixture.historical as select to_jsonb(l) receipt from mushiverse_referral.ledger l;
create table referral_fixture.old_claims as select to_jsonb(c) receipt from mushiverse_referral.claims c;
create table referral_fixture.wallet_before as select * from public.gacha_earned_wallets;
