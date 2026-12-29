-- REVIEW CANDIDATE ONLY: apply nowhere without explicit approval.
-- Preconditions match read-only production referral schema inspected 2026-12-29.
-- No wallet, ledger, identity, receipt, card or IAP row is written by this migration.
begin;
set local lock_timeout='3s';
set local statement_timeout='2min';
do $$begin
 if to_regclass('mushiverse_referral.rollout_100') is not null
 or not exists(select 1 from mushiverse_referral.rollout where singleton and not enabled)
 or mushiverse_social_v2.enabled() or mushiverse_social_v2.referral_payout_enabled()
 or (select md5(prosrc) from pg_proc where oid='mushiverse_referral.run_v1(uuid,text,text,timestamptz,text)'::regprocedure) is distinct from '08617c671755683c4d3f2a702d22014d'
 or not exists(select 1 from pg_constraint where conrelid='mushiverse_referral.ledger'::regclass and conname='ledger_amount_check' and pg_get_constraintdef(oid)='CHECK ((amount = 50))')
 then raise exception 'REFERRAL_100_PREFLIGHT'; end if;
end$$;
create table mushiverse_referral.rollout_100(
 singleton boolean primary key check(singleton),
 enabled boolean not null default false,
 open_at timestamptz,
 check(not enabled or open_at is not null)
);
insert into mushiverse_referral.rollout_100(singleton) values(true);
alter table mushiverse_referral.rollout_100 enable row level security;
revoke all on mushiverse_referral.rollout_100 from public,anon,authenticated,service_role;
-- Historical 50 receipts stay exactly as written; only extend future constraint.
alter table mushiverse_referral.ledger drop constraint ledger_amount_check,
 add constraint ledger_amount_check check(amount in (50,100));
-- Keep old clients on old behavior while no 100 cutoff exists. Once the
-- cutoff has been set, legacy requests fail closed even when V2 is paused.
-- Row lock serializes the gate transition with all in-flight claims.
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
 perform 1 from mushiverse_referral.rollout_100 where singleton and open_at is null for share;
 if not found then return pg_catalog.jsonb_build_object('ok',false,'reason','unavailable'); end if;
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

CREATE FUNCTION mushiverse_referral.run_100(p_user_id uuid, p_action text, p_code text, p_open_at timestamp with time zone, p_subject text)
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
 v_cutoff timestamptz;
 v_historical integer;
 v_month timestamptz:=(pg_catalog.date_trunc('month',pg_catalog.now() at time zone 'UTC') at time zone 'UTC');
begin
 select open_at into v_cutoff from mushiverse_referral.rollout_100
 where singleton and enabled and open_at<=pg_catalog.now() for share;
 if not found or mushiverse_social_v2.enabled() or mushiverse_social_v2.referral_payout_enabled() then
  return pg_catalog.jsonb_build_object('ok',false,'reason','unavailable'); end if;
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
  return pg_catalog.jsonb_build_object('ok',true,'code',v_code,'offer_reward',100,'eligible',v_created>=greatest(p_open_at,v_cutoff)
     and exists(select 1 from mushiverse_onboarding.partners p join mushiverse_onboarding.lesson_proof q on q.owner=p.owner
       where p.owner=p_user_id and p.stage in ('invite','home') and q.completed_turns=4)
     and not exists(select 1 from mushiverse_referral.claims where invitee_subject=v_subject or invitee_user_id=p_user_id)
     and not exists(select 1 from mushiverse_social_v2.invite_reward_ledger where invitee_id=p_user_id),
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
     select min(amount) into v_historical from mushiverse_referral.ledger
     where source_id=v_existing.id and ((event_type='referral_inviter' and beneficiary_subject=v_existing.inviter_subject)
        or (event_type='referral_invitee' and beneficiary_subject=v_existing.invitee_subject))
     having count(*)=2 and min(amount)=max(amount) and min(amount) in (50,100);
     if v_historical is null then return pg_catalog.jsonb_build_object('ok',false,'reason','unavailable'); end if;
     return pg_catalog.jsonb_build_object('ok',true,'claimed',true,'replayed',true,'reward',v_historical);
   end if;
   return pg_catalog.jsonb_build_object('ok',false,'reason','already_used_identity');
 end if;
 if exists(select 1 from mushiverse_social_v2.invite_reward_ledger where invitee_id=p_user_id) then
   return pg_catalog.jsonb_build_object('ok',false,'reason','already_used_identity'); end if;
 if v_created<greatest(p_open_at,v_cutoff) then return pg_catalog.jsonb_build_object('ok',false,'reason','new_account_only'); end if;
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
 values(v_claim,'referral_inviter',v_other_user,v_other,100),(v_claim,'referral_invitee',p_user_id,v_subject,100);
 -- Only existing earned/free wallet. No paid/IAP, card, draw or LR changes.
 insert into public.gacha_earned_wallets as wallet(user_id,balance) values(v_other_user,100),(p_user_id,100)
 on conflict(user_id) do update set balance=wallet.balance+excluded.balance;
 return pg_catalog.jsonb_build_object('ok',true,'claimed',true,'replayed',false,'reward',100);
end;
$function$
;
revoke all on function mushiverse_referral.run_100(uuid,text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function mushiverse_referral.run_100(uuid,text,text,timestamptz,text) to service_role;
create function public.referral_rewards_100(p_user_id uuid,p_action text,p_code text,p_open_at timestamptz,p_subject text)
returns jsonb language sql security invoker set search_path='' as $$
 select mushiverse_referral.run_100(p_user_id,p_action,p_code,p_open_at,p_subject);
$$;
revoke all on function public.referral_rewards_100(uuid,text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.referral_rewards_100(uuid,text,text,timestamptz,text) to service_role;
commit;
