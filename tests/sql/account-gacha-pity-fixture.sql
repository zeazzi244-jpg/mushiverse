-- Synthetic data only; candidate must already be loaded in disposable fixture DB.
begin;
do $$begin
 if current_database()<>'fixture' or current_setting('mushiverse.fixture',true) is distinct from 'on' then raise exception 'fixture required';end if;
end$$;
-- N base result, predictable card, no LR (inventory disabled normally).
create or replace function public.secure_gacha_uniform() returns double precision
language sql volatile set search_path='' as $$ select 0.9::double precision $$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
 e uuid:=gen_random_uuid(); id text:=gen_random_uuid()::text; other_id text:=gen_random_uuid()::text;
 r jsonb; n jsonb; before_balance bigint; prior record; i integer;
begin
 insert into auth.users(id,aud,role,email) select u,'authenticated','authenticated',u::text||'@fixture.invalid' from unnest(array[a,b,c,d,e]) u;
 insert into public.gacha_earned_wallets(user_id,balance) values(a,50),(b,1000),(c,50),(d,0),(e,50);
 insert into public.gacha_coin_wallets(user_id,balance) values(a,1000),(b,0),(c,0),(d,50),(e,0);
 n:=jsonb_build_object('card_id',1,'rarity','N');
 -- Different unorderable receipt timestamps. 29 known N/R only is provable.
 for i in 1..29 loop
  if i%2=0 then insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results,created_at)
   values(gen_random_uuid()::text,a,1,50,jsonb_build_array(n),now());
  else insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results,created_at)
   values(gen_random_uuid()::text,a,1,50,jsonb_build_array(n),now());end if;
 end loop;
 select * into prior from mv_pity_candidate.count_history(a);
 if prior.sr<>29 or prior.ssr<>29 then raise exception '29 verified history not carried';end if;
 r:=public.draw_unified_gacha_v1(id,a,1,false,false);
 if r->'results'->0->>'rarity' is distinct from 'SR' or r->>'free_balance' is distinct from '0' then raise exception '30th guarantee';end if;
 r:=public.draw_with_purchased_gacha_coins_and_lr(upper(id),a,1);
 if r->>'replayed' is distinct from 'true' or r->'results'->0->>'rarity' is distinct from 'SR' or r->>'paid_balance' is distinct from '1000' then raise exception 'cross-wallet receipt repeat';end if;
 if (select new_draws from mv_pity_candidate.counters where user_id=a)<>1 then raise exception 'replayed pity';end if;
 begin perform public.draw_unified_gacha_v1(id,a,10,true,false);raise exception 'mismatch accepted';exception when others then if sqlerrm<>'draw_count_mismatch' then raise;end if;end;
 begin perform public.draw_unified_gacha_v1(id,b,1,true,false);raise exception 'cross-user accepted';exception when others then if sqlerrm<>'draw_id_already_used' then raise;end if;end;
 -- 99 known lower rarity draws, then a batch: SSR on first card, ninth subsequent misses.
 for i in 1..99 loop
  insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results)
  values(gen_random_uuid()::text,b,1,50,jsonb_build_array(n));
 end loop;
 r:=public.draw_unified_gacha_v1(other_id,b,10,false,false);
 if r->'results'->0->>'rarity' is distinct from 'SSR' or jsonb_array_length(r->'results')<>10 or r->>'free_balance' is distinct from '550' then raise exception '100th guarantee and 10-pack debit';end if;
 if (select (sr_drought,ssr_drought,new_draws)=(9,9,10::bigint) from mv_pity_candidate.counters where user_id=b) is distinct from true then raise exception 'per-card counters';end if;
 -- Ambiguous ordering: the qualifying receipt proves two trailing N only.
 insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results)
 select gen_random_uuid()::text,c,10,450,jsonb_agg(case when j=8 then jsonb_build_object('card_id',1,'rarity','SSR') else n end order by j)
 from generate_series(1,10) j;
 insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results)
 values(gen_random_uuid()::text,c,1,50,jsonb_build_array(n));
 select * into prior from mv_pity_candidate.count_history(c);
 if prior.sr<>2 or prior.ssr<>2 then raise exception 'ambiguous history overcredited';end if;
 -- Receipt-only, refund hold, insufficient/gated balance never create counters.
 r:=public.draw_unified_gacha_v1(gen_random_uuid()::text,d,1,false,true);
 if r->>'reason' is distinct from 'draw_receipt_not_found' or exists(select 1 from mv_pity_candidate.counters where user_id=d) then raise exception 'receipt-only mutation';end if;
 r:=public.draw_unified_gacha_v1(gen_random_uuid()::text,d,1,false,false);
 if r->>'reason' is distinct from 'insufficient_balance' then raise exception 'paid gate bypass';end if;
 insert into public.apple_coin_refund_holds(user_id) values(d);
 begin perform public.draw_with_purchased_gacha_coins_and_lr(gen_random_uuid()::text,d,1);raise exception 'refund accepted';exception when others then if sqlerrm<>'apple_refund_reconciliation_required' then raise;end if;end;
 if exists(select 1 from mv_pity_candidate.counters where user_id=d) or (select balance from public.gacha_coin_wallets where user_id=d)<>50 then raise exception 'failed draw mutated';end if;
 -- Ambiguous duplicate historical identifiers must be rejected rather than counted.
 insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values('duplicate-fixture-id',e,1,50,jsonb_build_array(n));
 insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results) values('duplicate-fixture-id',e,1,50,jsonb_build_array(n));
 begin perform public.draw_unified_gacha_v1(gen_random_uuid()::text,e,1,true,false);raise exception 'ambiguous duplicate accepted';exception when others then if sqlerrm<>'pity_history_unverified' then raise;end if;end;
 if (select balance from public.gacha_earned_wallets where user_id=e)<>50 or exists(select 1 from mv_pity_candidate.counters where user_id=e) then raise exception 'invalid history mutation';end if;
 if has_schema_privilege('authenticated','mv_pity_candidate','USAGE')
 or has_function_privilege('authenticated','public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean)','EXECUTE')
 or not has_function_privilege('service_role','public.draw_with_purchased_gacha_coins(text,uuid,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.draw_with_purchased_gacha_coins(text,uuid,integer)','EXECUTE')
 then raise exception 'privilege leak';end if;
 raise notice 'Account pity: history lower bound, mixed source, boundaries, replay, mismatch, refund and fail closed passed';
end$$;
rollback;

begin;
-- N on rarity roll, card index arbitrary, LR success on third sampler call.
create temp sequence mv_pity_rng start 1;
create or replace function public.secure_gacha_uniform() returns double precision
language sql volatile set search_path='' as $$
 select case (pg_catalog.nextval('pg_temp.mv_pity_rng'::regclass)-1)%3 when 0 then 0.9 when 1 then 0.4 else 0.0 end::double precision
$$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r jsonb;
begin
 insert into auth.users(id,aud,role,email) values(a,'authenticated','authenticated','a@fixture.invalid'),(b,'authenticated','authenticated','b@fixture.invalid');
 insert into public.gacha_earned_wallets(user_id,balance) values(a,50);
 insert into public.gacha_coin_wallets(user_id,balance) values(b,50);
 insert into mv_pity_candidate.counters(user_id,sr_drought,ssr_drought) values(a,29,99),(b,29,99);
 update public.albaseraph_inventory set issued=2,distribution_enabled=true where singleton;
 r:=public.draw_unified_gacha_v1(gen_random_uuid()::text,a,1,false,false);
 if r->'results'->0->>'rarity' is distinct from 'LR' or r->'results'->0->>'edition' is distinct from '3' then raise exception 'LR must precede guarantee';end if;
 if (select (sr_drought,ssr_drought)=(0,0) from mv_pity_candidate.counters where user_id=a) is distinct from true then raise exception 'LR not counted';end if;
 r:=public.draw_with_purchased_gacha_coins_and_lr(gen_random_uuid()::text,b,1);
 if r->'results'->0->>'rarity' is distinct from 'SSR' or (select issued from public.albaseraph_inventory where singleton)<>3 then raise exception 'soldout must preserve guarantee cap';end if;
 raise notice 'LR precedence, both counters reset, sold-out cap passed';
end$$;
rollback;
