\set ON_ERROR_STOP on
-- DISPOSABLE DATABASE ONLY. This is not a production migration.
do $$ begin
 if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;
end $$;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean,raw_app_meta_data jsonb,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{"is_anonymous":false}'::jsonb$$;
create table public.user_follows(follower_id uuid, followed_id uuid, created_at timestamptz not null default now());
insert into public.user_follows(follower_id,followed_id) values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
insert into auth.users select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,now(),false,case when i=4 then '{}'::jsonb else '{"mushiverse_friends_eligible":true}'::jsonb end,null from generate_series(1,6) i;
create table public.gacha_earned_draws(draw_id text primary key,user_id uuid not null references auth.users(id),draw_count integer not null,coins_spent integer not null,results jsonb not null,created_at timestamptz not null default now());
create table public.gacha_paid_draws(like public.gacha_earned_draws including all);
insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values
 ('A1','00000000-0000-4000-8000-000000000005',1,50,'[{"card_id":1,"rarity":"N"}]'),
 ('A2','00000000-0000-4000-8000-000000000005',1,50,'[{"card_id":1,"rarity":"R"}]');
insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results) values
 ('B1','00000000-0000-4000-8000-000000000006',1,50,'[{"card_id":2,"rarity":"N"}]');
create schema mushiverse_onboarding;
create table mushiverse_onboarding.partners(owner uuid primary key,card_id text not null,stage text not null,granted_at timestamptz not null default now());
-- Preserve dummy wallet/billing/referral rows to detect accidental writes
-- beyond just the existing earned/paid receipts, follows and auth users.
create table public.gacha_earned_wallets(user_id uuid primary key,balance bigint not null);
create table public.gacha_coin_wallets(user_id uuid primary key,balance bigint not null);
create table public.apple_purchase_claims(id bigint primary key,user_id uuid,status text);
create table public.apple_coin_pack_catalog(product_id text primary key,coins int);
create schema mushiverse_referral;
create table mushiverse_referral.rollout(singleton boolean primary key,enabled boolean);
insert into public.gacha_earned_wallets values('00000000-0000-4000-8000-000000000005',123);
insert into public.gacha_coin_wallets values('00000000-0000-4000-8000-000000000006',456);
insert into public.apple_purchase_claims values(1,'00000000-0000-4000-8000-000000000006','fixture');
insert into public.apple_coin_pack_catalog select 'fixture-'||i,i*100 from generate_series(1,7)i;
insert into mushiverse_referral.rollout values(true,false);
create schema fixture_audit;
create function fixture_audit.protected_fingerprints() returns jsonb language sql stable as $$
select jsonb_build_object(
 'auth',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from auth.users x),
 'earned',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by draw_id)::text,'[]')) from public.gacha_earned_draws x),
 'paid',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by draw_id)::text,'[]')) from public.gacha_paid_draws x),
 'follows',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by follower_id,followed_id)::text,'[]')) from public.user_follows x),
 'partners',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by owner)::text,'[]')) from mushiverse_onboarding.partners x),
 'earned_wallet',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by user_id)::text,'[]')) from public.gacha_earned_wallets x),
 'paid_wallet',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by user_id)::text,'[]')) from public.gacha_coin_wallets x),
 'purchases',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.apple_purchase_claims x),
 'iap',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by product_id)::text,'[]')) from public.apple_coin_pack_catalog x),
 'referral',(select md5(coalesce(jsonb_agg(to_jsonb(x) order by singleton)::text,'[]')) from mushiverse_referral.rollout x)
)
$$;
create table fixture_audit.snapshot as select fixture_audit.protected_fingerprints() fingerprints;
