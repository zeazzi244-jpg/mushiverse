-- REVIEW ONLY / DEFAULT OFF. Do not apply or grant until separately approved.
-- 100 earned/free Mushi Coins once per newly created confirmed account.
begin;
set local lock_timeout='3s';
set local statement_timeout='2min';
do $$begin
 if to_regnamespace('mushiverse_welcome') is not null
 or to_regprocedure('public.welcome_reward_v1(text)') is not null
 then raise exception 'WELCOME_PREFLIGHT existing object';end if;
 if to_regclass('public.gacha_earned_wallets') is null
 or to_regclass('auth.users') is null
 or to_regprocedure('auth.uid()') is null
 then raise exception 'WELCOME_PREFLIGHT missing prerequisites';end if;
 if not exists(select 1 from pg_constraint where conrelid='public.gacha_earned_wallets'::regclass and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (user_id)')
 then raise exception 'WELCOME_PREFLIGHT wallet identity mismatch';end if;
end$$;
create schema mushiverse_welcome;
revoke all on schema mushiverse_welcome from public,anon,authenticated,service_role;
create table mushiverse_welcome.config(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 installed_at timestamptz not null default clock_timestamp(),
 starts_at timestamptz,
 daily_limit integer not null default 100 check(daily_limit between 1 and 100),
 pepper uuid not null default gen_random_uuid(),
 check(not enabled or starts_at is not null),
 check(starts_at is null or starts_at>=installed_at)
);
insert into mushiverse_welcome.config(singleton) values(true);
-- A private receipt remains after deletion to prevent a repeat grant to
-- the same normalized verified email. No raw email; no FK preventing deletion.
create table mushiverse_welcome.receipts(
 user_id uuid primary key,
 email_digest bytea unique not null check(octet_length(email_digest)=32),
 amount integer not null check(amount=100),
 awarded_at timestamptz not null,
 award_day date not null
);
create index welcome_award_day on mushiverse_welcome.receipts(award_day);
alter table mushiverse_welcome.config enable row level security;
alter table mushiverse_welcome.receipts enable row level security;
revoke all on all tables in schema mushiverse_welcome from public,anon,authenticated,service_role;

-- Internal SECURITY DEFINER only; it never accepts caller-supplied owner,
-- amount, email, timestamp, balance or reward ID. No use of user_metadata.
create function mushiverse_welcome.reward(p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 c mushiverse_welcome.config%rowtype;
 u record;
 t timestamptz;
 day_jst date;
 digest bytea;
 receipt_owner uuid;
 base jsonb:='{"version":"welcome100-v1","amount":100}';
begin
 if actor is null or p_action is null or p_action not in ('status','claim')
 then return base||jsonb_build_object('state','unavailable');end if;
 base:=base||jsonb_build_object('owner',actor);
 -- Refuse unknown/old/unverified/banned accounts before taking the global
 -- budget lock. Current server rows are checked, not a stale JWT metadata claim.
 select * into c from mushiverse_welcome.config where singleton;
 if not found or not c.enabled or c.starts_at is null then
  return base||jsonb_build_object('state','off');
 end if;
 select created_at,email_confirmed_at,is_anonymous,deleted_at,banned_until,email into u from auth.users where id=actor;
 t:=clock_timestamp();
 if not found or u.created_at is null or u.created_at<c.starts_at or u.created_at>t
 or u.email_confirmed_at is null or u.email_confirmed_at<u.created_at or u.email_confirmed_at>t
 or u.is_anonymous is distinct from false or u.deleted_at is not null
 or (u.banned_until is not null and u.banned_until>t)
 or u.email is null or length(btrim(u.email))=0 then
  return base||jsonb_build_object('state','ineligible');
 end if;
 if exists(select 1 from mushiverse_welcome.receipts where user_id=actor) then
  return base||jsonb_build_object('state','received');
 end if;
 -- Preflight these for BOTH status and claim, keeping repeat/capped calls
 -- away from the singleton lock; all conditions are rechecked after locking.
 digest:=sha256(convert_to(c.pepper::text||':'||lower(btrim(u.email)),'UTF8'));
 select r.user_id into receipt_owner from mushiverse_welcome.receipts r
 where r.user_id=actor or r.email_digest=digest order by (r.user_id=actor) desc limit 1;
 if found then
  return base||jsonb_build_object('state',case when receipt_owner=actor then 'received' else 'ineligible' end);
 end if;
 day_jst:=timezone('Asia/Tokyo',t)::date;
 if (select count(*) from mushiverse_welcome.receipts where award_day=day_jst)>=c.daily_limit then
  -- Another session may have settled this same actor just as the daily
  -- capacity filled. A durable receipt always takes precedence.
  if exists(select 1 from mushiverse_welcome.receipts where user_id=actor)
  then return base||jsonb_build_object('state','received');end if;
  return base||jsonb_build_object('state','deferred');
 end if;
 if p_action='status' then return base||jsonb_build_object('state','ready');end if;
 -- Claim and operator stop serialize on this singleton; an already-started
 -- transaction completes or rolls back as a unit before STOP takes effect.
 select * into c from mushiverse_welcome.config where singleton for update;
 if not found or not c.enabled or c.starts_at is null then
  return base||jsonb_build_object('state','off');
 end if;
 select created_at,email_confirmed_at,is_anonymous,deleted_at,banned_until,email into u from auth.users where id=actor for share;
 t:=clock_timestamp();
 if not found or u.created_at is null or u.created_at<c.starts_at or u.created_at>t
 or u.email_confirmed_at is null or u.email_confirmed_at<u.created_at or u.email_confirmed_at>t
 or u.is_anonymous is distinct from false or u.deleted_at is not null
 or (u.banned_until is not null and u.banned_until>t)
 or u.email is null or length(btrim(u.email))=0 then
  return base||jsonb_build_object('state','ineligible');
 end if;
 if exists(select 1 from mushiverse_welcome.receipts where user_id=actor) then
  return base||jsonb_build_object('state','received');
 end if;
 digest:=sha256(convert_to(c.pepper::text||':'||lower(btrim(u.email)),'UTF8'));
 if exists(select 1 from mushiverse_welcome.receipts where email_digest=digest)
 then return base||jsonb_build_object('state','ineligible');end if;
 day_jst:=timezone('Asia/Tokyo',t)::date;
 if (select count(*) from mushiverse_welcome.receipts where award_day=day_jst)>=c.daily_limit
 then return base||jsonb_build_object('state','deferred');end if;
 -- Both the receipt and +100 wallet increment are in the same transaction.
 -- The existing balance is incremented, never overwritten; bonus fields and
 -- all purchased-credit/card/payment/referral tables remain untouched.
 insert into mushiverse_welcome.receipts(user_id,email_digest,amount,awarded_at,award_day)
 values(actor,digest,100,t,day_jst);
 insert into public.gacha_earned_wallets(user_id,balance) values(actor,100)
 on conflict(user_id) do update set balance=public.gacha_earned_wallets.balance+excluded.balance;
 return base||jsonb_build_object('state','received');
end$$;
revoke all on function mushiverse_welcome.reward(text) from public,anon,authenticated,service_role;

-- Public RPC wrapper remains SECURITY INVOKER and not executable by any
-- API caller until a separate operator-approved activation transaction.
create function public.welcome_reward_v1(p_action text) returns jsonb
language sql security invoker set search_path='' as $$
 select mushiverse_welcome.reward(p_action)
$$;
revoke all on function public.welcome_reward_v1(text) from public,anon,authenticated,service_role;
commit;
