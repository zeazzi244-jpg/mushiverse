\set ON_ERROR_STOP on
-- Disposable fixture only; no production data/credentials.
do $$begin
 if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;
end$$;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(
 id uuid primary key,email text,created_at timestamptz,email_confirmed_at timestamptz,
 is_anonymous boolean not null default false,banned_until timestamptz,deleted_at timestamptz
);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.gacha_earned_wallets(
 user_id uuid primary key references auth.users(id) on delete cascade,
 balance bigint not null default 0 check(balance>=0),
 bonus_day integer not null default 0 check(bonus_day between 0 and 365),
 streak integer not null default 0 check(streak>=0),
 last_claim date
);
create table public.gacha_coin_wallets(user_id uuid primary key,balance bigint not null);
create table public.gacha_earned_draws(draw_id text primary key,user_id uuid,results jsonb);
create table public.gacha_paid_draws(like public.gacha_earned_draws including all);
create table public.apple_purchase_claims(id bigint primary key,user_id uuid,status text);
create table public.apple_coin_pack_catalog(product_id text primary key,coins int);
create schema mushiverse_onboarding;
create table mushiverse_onboarding.partners(owner uuid primary key,card_id text,stage text);
create schema mushiverse_referral;
create table mushiverse_referral.ledger(event text primary key,owner uuid,coins integer);
insert into auth.users values('00000000-0000-4000-8000-000000000001','existing@example.invalid',now()-interval '1 day',now()-interval '1 day',false,null,null);
insert into public.gacha_earned_wallets values('00000000-0000-4000-8000-000000000001',987,6,4,date '2026-12-20');
insert into public.gacha_coin_wallets values('00000000-0000-4000-8000-000000000001',456);
insert into public.gacha_earned_draws values('earned','00000000-0000-4000-8000-000000000001','[{"card_id":1}]');
insert into public.gacha_paid_draws values('paid','00000000-0000-4000-8000-000000000001','[{"card_id":2}]');
insert into public.apple_purchase_claims values(1,'00000000-0000-4000-8000-000000000001','fixture');
insert into public.apple_coin_pack_catalog select 'fixture-'||i,i*100 from generate_series(1,7)i;
insert into mushiverse_onboarding.partners values('00000000-0000-4000-8000-000000000001','classic-1','home');
insert into mushiverse_referral.ledger values('fixture','00000000-0000-4000-8000-000000000001',50);
create schema fixture_audit;
create function fixture_audit.protected() returns jsonb language sql stable as $$
 select jsonb_build_object(
 'auth',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from auth.users x),
 'old_earned',(select to_jsonb(x) from public.gacha_earned_wallets x where user_id='00000000-0000-4000-8000-000000000001'),
 'paid_wallet',(select md5(jsonb_agg(to_jsonb(x) order by user_id)::text) from public.gacha_coin_wallets x),
 'earned_draws',(select md5(jsonb_agg(to_jsonb(x) order by draw_id)::text) from public.gacha_earned_draws x),
 'paid_draws',(select md5(jsonb_agg(to_jsonb(x) order by draw_id)::text) from public.gacha_paid_draws x),
 'purchases',(select md5(jsonb_agg(to_jsonb(x) order by id)::text) from public.apple_purchase_claims x),
 'catalog',(select md5(jsonb_agg(to_jsonb(x) order by product_id)::text) from public.apple_coin_pack_catalog x),
 'partner',(select md5(jsonb_agg(to_jsonb(x) order by owner)::text) from mushiverse_onboarding.partners x),
 'referral',(select md5(jsonb_agg(to_jsonb(x) order by event)::text) from mushiverse_referral.ledger x))
$$;
