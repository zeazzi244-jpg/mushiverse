\set ON_ERROR_STOP on
-- Disposable fixture schema only; no external connection or user data.
\ir online-private-phase1-bootstrap.sql
alter table auth.users add column created_at timestamptz not null default (now()-interval '2 days');
alter table auth.users add column phone_confirmed_at timestamptz;
create table public.gacha_coin_wallets(user_id uuid primary key references auth.users(id),balance bigint not null);
insert into public.gacha_coin_wallets values('00000000-0000-4000-8000-000000000005',777);
-- Prove unchanged behavior when the first-partner candidate is not installed.
do $$
begin
 assert mushiverse_friend_duel.owned('00000000-0000-4000-8000-000000000005',1)->>'copies'='2';
 assert mushiverse_friend_duel.owned('00000000-0000-4000-8000-000000000005',1)->>'rarity'='R';
end
$$;
\ir ../../supabase/candidates/first_partner_v1.sql
insert into auth.users(id,email_confirmed_at,is_anonymous,raw_app_meta_data,banned_until,created_at,phone_confirmed_at)
select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 case when i in (9,10) then null else clock_timestamp() end,
 i=8,
 '{"mushiverse_friends_eligible":true}'::jsonb,
 case when i=11 then clock_timestamp()+interval '1 day' else null end,
 clock_timestamp(),
 case when i=10 then clock_timestamp() else null end
from generate_series(7,15) i;
-- Installing SQL is not activation; all new grants are initially disabled.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000015',false);
do $$begin assert public.first_partner_v1('resume') is null;end$$;
reset role;
do $$begin
 assert (select enabled is false from mushiverse_onboarding.rollout);
 assert (select count(*) from mushiverse_onboarding.partners)=0;
end$$;
-- Enable only this disposable fixture.
update mushiverse_onboarding.rollout set enabled=true;
-- Installed production may have no legacy starter schema. Verify the
-- exact candidate grants safely before that optional table exists.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000015',false);
do $$begin assert public.first_partner_v1('resume')->>'stage'='battle';end$$;
reset role;
-- The optional legacy starter schema on the owner-tested stable app. Keep
-- its actual migration and API unchanged; isolate only its LR dependencies.
create table public.albaseraph_inventory(singleton boolean primary key,issued smallint not null,distribution_enabled boolean not null);
insert into public.albaseraph_inventory values(true,0,false);
create function public.secure_gacha_uniform() returns double precision language sql immutable as $$select 1.0::double precision$$;
\ir ../../supabase/migrations/20261219060432_starter_gacha_v1.sql
set role service_role;
do $$
declare prior jsonb;
begin
 prior:=public.starter_gacha_v1('00000000-0000-4000-8000-000000000014',true,true);
 assert prior->>'eligible'='false';
 assert jsonb_array_length(prior->'draw'->'results')=3;
 assert public.starter_gacha_v1('00000000-0000-4000-8000-000000000014',true,true)=prior;
end$$;
reset role;

-- Authorization boundaries and database constraints (not merely JS restrictions).
do $$
begin
 assert not has_schema_privilege('authenticated','mushiverse_onboarding','USAGE');
 assert not has_table_privilege('authenticated','mushiverse_onboarding.partners','SELECT');
 assert not has_table_privilege('authenticated','mushiverse_onboarding.partners','INSERT');
 assert not has_table_privilege('anon','mushiverse_onboarding.partners','SELECT');
 assert not has_table_privilege('service_role','mushiverse_onboarding.partners','UPDATE');
 assert not has_function_privilege('anon','public.first_partner_v1(text)','EXECUTE');
 assert not has_function_privilege('service_role','public.first_partner_v1(text)','EXECUTE');
 assert has_function_privilege('authenticated','public.first_partner_v1(text)','EXECUTE');
 assert not has_function_privilege('authenticated','mushiverse_friend_duel.owned_receipt_items(uuid)','EXECUTE');
 assert not has_function_privilege('service_role','mushiverse_friend_duel.owned_receipt_items(uuid)','EXECUTE');
 assert (select relrowsecurity from pg_class where oid='mushiverse_onboarding.partners'::regclass);
 assert (select relrowsecurity from pg_class where oid='mushiverse_onboarding.rollout'::regclass);
 assert (select relrowsecurity from pg_class where oid='mushiverse_onboarding.lesson_proof'::regclass);
 assert not has_table_privilege('authenticated','mushiverse_onboarding.lesson_proof','UPDATE');
 assert not has_function_privilege('anon','public.first_partner_proof_begin_v1()','EXECUTE');
 assert not has_function_privilege('service_role','public.first_partner_proof_step_v1(uuid,integer,text,boolean)','EXECUTE');
 begin
  insert into mushiverse_onboarding.partners(owner,card_id) values('00000000-0000-4000-8000-000000000007','mv-classic-041');
  raise exception 'non-N constraint ineffective';
 exception when check_violation then null;
 end;
end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','',false);
do $$
begin
 begin
  perform public.first_partner_v1('resume');
  raise exception 'unauthenticated grant accepted';
 exception when raise_exception then
  assert SQLERRM='authentication_required';
 end;
end$$;
do $$
declare who integer;
begin
 -- Old account, anonymous, unverified, banned, nonexistent.
 foreach who in array array[5,8,9,11,14,99] loop
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-'||lpad(who::text,12,'0'),false);
  assert public.first_partner_v1('resume') is null;
  assert public.first_partner_v1('finish_battle') is null;
 end loop;
end$$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',false);
do $$
declare first jsonb; next jsonb; proof jsonb; stale uuid; attempt uuid; expected text; i integer;
begin
 assert public.first_partner_v1('finish_battle') is null;
 assert public.first_partner_v1('finish_invite') is null;
 begin
  perform public.first_partner_v1('grant_again');
  raise exception 'invalid action accepted';
 exception when raise_exception then
  assert SQLERRM='invalid_action';
 end;
 first:=public.first_partner_v1('resume');
 assert first->>'rarity'='N';
 assert first->>'cardId' ~ '^mv-classic-(00[1-9]|0[1-3][0-9]|040)$';
 assert first->>'stage'='battle';
 for i in 1..20 loop
  assert public.first_partner_v1('resume')=first;
 end loop;
 assert public.first_partner_v1('finish_invite')=first;
 assert public.first_partner_v1('finish_battle')=first;
 proof:=public.first_partner_proof_begin_v1();stale:=(proof->>'attempt')::uuid;
 proof:=public.first_partner_proof_begin_v1();attempt:=(proof->>'attempt')::uuid;
 assert stale<>attempt;
 assert public.first_partner_proof_step_v1(stale,1,'rock',false) is null;
 assert public.first_partner_proof_step_v1(attempt,2,'scissors',false) is null;
 assert public.first_partner_proof_step_v1(attempt,1,'paper',false) is null;
 assert public.first_partner_proof_step_v1(attempt,1,'rock',true) is null;
 for i in 1..4 loop
  expected:=case i when 1 then 'rock' when 2 then 'scissors' when 3 then 'paper' else proof->>'finalHand' end;
  if i=4 then assert public.first_partner_proof_step_v1(attempt,i,expected,false) is null; end if;
  assert public.first_partner_proof_step_v1(attempt,i,expected,i=4)->>'accepted'='true';
  assert public.first_partner_proof_step_v1(attempt,i,expected,i=4)->>'accepted'='true';
  if i<4 then assert public.first_partner_v1('finish_battle')=first; end if;
 end loop;
 next:=public.first_partner_v1('finish_battle');
 assert next->>'stage'='invite' and next->>'cardId'=first->>'cardId';
 assert public.first_partner_v1('finish_battle')=next;
 assert public.first_partner_v1('resume')=next;
 next:=public.first_partner_v1('finish_invite');
 assert next->>'stage'='home' and next->>'cardId'=first->>'cardId';
 assert public.first_partner_v1('resume')=next;
 assert public.first_partner_v1('finish_battle')=next;
 assert public.first_partner_v1('finish_invite')=next;
end$$;
-- Phone verification is also eligible and account switching changes owner.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',false);
do $$ begin assert public.first_partner_v1('resume')->>'stage'='battle'; end$$;
reset role;

-- A durable starter remains a distinct one-copy source in ordinary and trusted
-- inventory. Existing receipts/wallets remain untouched, even for matching IDs.
do $$
declare a uuid:='00000000-0000-4000-8000-000000000007'; c integer; result jsonb;
begin
 assert (select count(*) from mushiverse_onboarding.partners)=3;
 assert (select count(*) from mushiverse_onboarding.partners where owner=a)=1;
 assert (select count(*) from public.gacha_paid_draws)=1;
 assert (select count(*) from mushiverse_starter.receipts)=1;
 assert (select jsonb_array_length(results) from mushiverse_starter.receipts where user_id='00000000-0000-4000-8000-000000000014')=3;
 assert (select issued from public.albaseraph_inventory where singleton)=0;
 assert (select count(*) from public.gacha_earned_draws)=2;
 assert (select balance from public.gacha_coin_wallets where user_id='00000000-0000-4000-8000-000000000005')=777;
 select substring(card_id,12)::integer into c from mushiverse_onboarding.partners where owner=a;
 assert mushiverse_friend_duel.owned(a,c)=jsonb_build_object('card_id',c,'copies',1,'rarity','N');
 assert (select count(*) from mushiverse_friend_duel.owned_receipt_items(a))=1;
 assert mushiverse_friend_duel.owned('00000000-0000-4000-8000-000000000005',1)->>'copies'='2';
 assert mushiverse_friend_duel.owned('00000000-0000-4000-8000-000000000005',1)->>'rarity'='R';
 result:=public.friend_duel_v1(a,'cards');
 assert result->>'ok'='true';
 assert result->'cards'=jsonb_build_array(jsonb_build_object('card_id',c,'copies',1,'rarity','N'));
 -- Fixture draw of same card counts a second independent copy only.
 insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results)
 values('starter_same_card_fixture',a,1,50,jsonb_build_array(jsonb_build_object('card_id',c,'rarity','N')));
 assert mushiverse_friend_duel.owned(a,c)->>'copies'='2';
 assert public.friend_duel_v1(a,'cards')->'cards'=jsonb_build_array(jsonb_build_object('card_id',c,'copies',2,'rarity','N'));
 delete from public.gacha_earned_draws where draw_id='starter_same_card_fixture';
 update mushiverse_online_v2.battle_system_config set private_enabled=true,combat_enabled=true where id=1;
end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',false);
do $$
declare r jsonb; card integer;
begin
 card:=substring(public.first_partner_v1('resume')->>'cardId',12)::integer;
 r:=public.battle_private_lobby_v2('cards');
 assert r->>'ok'='true';
 assert r->'cards'=jsonb_build_array(jsonb_build_object('card_id',card,'copies',1,'rarity','N'));
end$$;
-- Relogin/account switch: another eligible owner cannot read or change A's row.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',false);
do $$ begin assert public.first_partner_v1('resume')->>'stage'='battle'; end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',false);
do $$ begin assert public.first_partner_v1('resume')->>'stage'='home'; end$$;
reset role;
-- Rollout policy protects existing users but must not erase a past grant.
update mushiverse_onboarding.rollout set enabled=false,starts_at=clock_timestamp()+interval '1 day';
set role authenticated;
do $$ begin assert public.first_partner_v1('resume')->>'stage'='home'; end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
do $$ begin assert public.first_partner_v1('resume') is null; end$$;
reset role;
update mushiverse_onboarding.rollout set enabled=true,starts_at=clock_timestamp()-interval '1 day';
select 'starter SQL: default-off verified grants, resume, stages, ACLs/RLS, legacy starter + wallet isolation, online inventory PASS';
