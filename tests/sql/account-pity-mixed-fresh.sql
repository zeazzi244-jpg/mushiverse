-- Disposable DB only, mixed fresh settlements using both public API RPCs.
begin;
do $$begin if current_database()<>'fixture' or current_user<>'fixture' or current_setting('mushiverse.fixture',true) is distinct from 'on' then raise exception 'fixture required';end if;end$$;
create or replace function public.secure_gacha_uniform() returns double precision language sql volatile set search_path='' as $$select 0.9::double precision$$;
do $$
declare a uuid:=gen_random_uuid(); r jsonb; cards jsonb:='[]'::jsonb; id text; paid_id text; rare jsonb; step integer;
begin
 insert into auth.users(id) values(a);
 insert into public.gacha_earned_wallets(user_id,balance) values(a,500);
 insert into public.gacha_coin_wallets(user_id,balance) values(a,4050);
 update public.albaseraph_inventory set distribution_enabled=false where singleton;
 id:=gen_random_uuid()::text;
 r:=public.draw_unified_gacha_v1(id,a,10,true,false);cards:=cards||(r->'results');
 if r->>'free_balance'<>'50' or r->>'paid_balance'<>'4050' then raise exception 'earned preference';end if;
 r:=public.draw_unified_gacha_v1(gen_random_uuid()::text,a,1,true,false);cards:=cards||(r->'results');
 if r->>'free_balance'<>'0' then raise exception 'earned debit';end if;
 for step in 1..8 loop
  paid_id:=gen_random_uuid()::text;
  if step%3=0 then r:=public.draw_with_purchased_gacha_coins(paid_id,a,10);
  elsif step%2=0 then r:=public.draw_unified_gacha_v1(paid_id,a,10,true,false);
  else r:=public.draw_with_purchased_gacha_coins_and_lr(paid_id,a,10);end if;
  cards:=cards||(r->'results');
 end loop;
 r:=public.draw_unified_gacha_v1(upper(paid_id),a,10,true,false);
 if r->>'replayed' is distinct from 'true' or r->>'draw_id' is distinct from upper(paid_id) then raise exception 'legacy uppercase reply compatibility';end if;
 for step in 1..9 loop
  r:=public.draw_unified_gacha_v1(gen_random_uuid()::text,a,1,true,false);cards:=cards||(r->'results');
 end loop;
 select jsonb_agg(jsonb_build_array(ord,card->>'rarity') order by ord) into rare from jsonb_array_elements(cards) with ordinality a(card,ord) where card->>'rarity'<>'N';
 if jsonb_array_length(cards)<>100 or rare is distinct from '[[30,"SR"],[60,"SR"],[90,"SR"],[100,"SSR"]]'::jsonb then raise exception 'mixed fresh guarantees incorrect: %',rare;end if;
 if (select balance from public.gacha_earned_wallets where user_id=a)<>0 or (select balance from public.gacha_coin_wallets where user_id=a)<>0 then raise exception 'mixed cost mismatch';end if;
 if (select (sr_drought,ssr_drought,new_draws)=(0,0,100::bigint) from mv_pity_candidate.counters where user_id=a) is distinct from true then raise exception 'mixed counter mismatch';end if;
 if public.read_unified_gacha_v1(a,0)->'account_summary'->'pity' is distinct from '{"sr_remaining":30,"ssr_remaining":100,"basis":"committed_counter"}'::jsonb then raise exception 'mixed status mismatch';end if;
 raise notice 'Mixed fresh 100 cards: earned 11 + paid 89; SR 30/60/90, SSR 100, both exact costs, uppercase replay, status reset passed';
end$$;
rollback;

-- The legacy lower-level service RPC retains its old no-LR lottery while
-- sharing the same atomic pity engine. Only wrapper routes can allocate LR.
begin;
insert into auth.users(id) values('44444444-4444-4444-8444-444444444444');
insert into public.gacha_coin_wallets(user_id,balance) values('44444444-4444-4444-8444-444444444444',50);
insert into mv_pity_candidate.counters(user_id,sr_drought,ssr_drought) values('44444444-4444-4444-8444-444444444444',29,99);
update public.albaseraph_inventory set issued=2,distribution_enabled=true where singleton;
create temp sequence mv_pity_base_rng start 1;
create or replace function public.secure_gacha_uniform() returns double precision language sql volatile set search_path='' as $$
 select case (pg_catalog.nextval('pg_temp.mv_pity_base_rng'::regclass)-1)%3 when 0 then 0.9 when 1 then 0.4 else 0.0 end::double precision $$;
grant usage on sequence mv_pity_base_rng to service_role;
set local role service_role;
select public.draw_with_purchased_gacha_coins('dddddddd-dddd-4ddd-8ddd-dddddddddddd','44444444-4444-4444-8444-444444444444',1);
reset role;
do $$begin
 if (select results->0->>'rarity' from public.gacha_paid_draws where draw_id='dddddddd-dddd-4ddd-8ddd-dddddddddddd') is distinct from 'SSR'
 or (select issued from public.albaseraph_inventory where singleton)<>2
 or (select new_draws from mv_pity_candidate.counters where user_id='44444444-4444-4444-8444-444444444444')<>1 then raise exception 'legacy direct route pity/LR compatibility';end if;
 raise notice 'Actual service_role direct base RPC: SSR guarantee, unchanged old no-LR path, one counter passed';
end$$;
rollback;
