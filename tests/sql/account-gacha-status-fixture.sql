-- Tests use only synthetic data and rollback all changes.
begin;
do $$begin
 if current_database()<>'fixture' or current_user<>'fixture' or current_setting('mushiverse.fixture',true) is distinct from 'on' then
  raise exception 'disposable account status fixture required';
 end if;
end$$;
create or replace function public.secure_gacha_uniform() returns double precision
language sql volatile set search_path='' as $$ select 0.9::double precision $$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
  before_page jsonb; after_page jsonb; old_page jsonb; summary jsonb; i integer; receipt_id text;
begin
 insert into auth.users(id) values(a),(b),(c),(d);
 insert into public.gacha_earned_wallets(user_id,balance) values(a,50),(b,10),(c,50),(d,50);
 insert into public.gacha_coin_wallets(user_id,balance) values(a,600);
 -- The first 51 receipts are not all in page zero. The oldest has LR and
 -- an ordinary card also obtained more recently. Aggregation must span sources.
 insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results,created_at)
 values(gen_random_uuid()::text,a,10,450,
  '[{"card_id":101,"rarity":"LR","edition":2},{"card_id":7,"rarity":"SSR"},{"card_id":7,"rarity":"N"},
  {"card_id":7,"rarity":"N"},{"card_id":7,"rarity":"N"},{"card_id":7,"rarity":"N"},{"card_id":7,"rarity":"N"},
  {"card_id":7,"rarity":"N"},{"card_id":7,"rarity":"N"},{"card_id":7,"rarity":"N"}]'::jsonb,
  now()-interval '2 days');
 for i in 1..50 loop
  insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results,created_at)
  values(gen_random_uuid()::text,a,1,50,'[{"card_id":7,"rarity":"N"}]'::jsonb,now());
 end loop;
 insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results)
 values(gen_random_uuid()::text,b,1,50,'[{"card_id":8,"rarity":"R"}]'::jsonb);
 before_page:=public.read_unified_gacha_v1(a,0);
 old_page:=public.read_unified_gacha_v1(a,1);
 summary:=before_page->'account_summary';
 if before_page-'account_summary' is distinct from mv_pity_candidate.legacy_status_page(a,0)
 or jsonb_array_length(before_page->'draws')<>50 or jsonb_array_length(old_page->'draws')<>1
 or summary is distinct from old_page->'account_summary' then raise exception 'legacy pagination/summary drift';end if;
 if summary->>'status' is distinct from 'verified'
  or summary->'lr_editions' is distinct from '[2]'::jsonb
  or summary->'owned_cards' is distinct from '[{"card_id":7,"rarity":"N","copies":58},{"card_id":7,"rarity":"SSR","copies":1}]'::jsonb
 then raise exception 'old receipts missing or inflated: %',summary;end if;
 if summary->'pity' is distinct from '{"sr_remaining":22,"ssr_remaining":92,"basis":"proven_history_lower_bound"}'::jsonb
 then raise exception 'history lower bound preview';end if;
 if exists(select 1 from mv_pity_candidate.counters where user_id=a) then raise exception 'read initialized counters';end if;
 if (public.read_unified_gacha_v1(b,0)->'account_summary'->'owned_cards')
  is distinct from '[{"card_id":8,"rarity":"R","copies":1}]'::jsonb then raise exception 'cross-account leak';end if;
 receipt_id:=gen_random_uuid()::text;
 perform public.draw_unified_gacha_v1(receipt_id,a,1,true,false);
 after_page:=public.read_unified_gacha_v1(a,0);
 if after_page->'account_summary'->'pity' is distinct from '{"sr_remaining":21,"ssr_remaining":91,"basis":"committed_counter"}'::jsonb
 then raise exception 'committed counters not read';end if;
 perform public.draw_unified_gacha_v1(upper(receipt_id),a,1,true,false);
 if after_page is distinct from public.read_unified_gacha_v1(a,0) then raise exception 'replay status drift';end if;
 -- Tampered history yields an explicit unknown status, never a zero inventory.
 insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results)
 values(gen_random_uuid()::text,c,1,50,'[{"card_id":999,"rarity":"N"}]'::jsonb);
 if (public.read_unified_gacha_v1(c,0)->'account_summary') is distinct from '{"status":"unverified"}'::jsonb
 then raise exception 'invalid ID accepted';end if;
 insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results)
 values('duplicate-owner-test',d,1,50,'[{"card_id":1,"rarity":"N"}]'::jsonb);
 insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results)
 values('duplicate-owner-test',d,1,50,'[{"card_id":1,"rarity":"N"}]'::jsonb);
 if (public.read_unified_gacha_v1(d,0)->'account_summary') is distinct from '{"status":"unverified"}'::jsonb
 then raise exception 'duplicate receipt accepted';end if;
 if has_function_privilege('authenticated','public.read_unified_gacha_v1(uuid,integer)','EXECUTE')
 or has_function_privilege('anon','public.read_unified_gacha_v1(uuid,integer)','EXECUTE')
 or has_function_privilege('service_role','mv_pity_candidate.account_summary(uuid)','EXECUTE')
 or not has_function_privilege('service_role','public.read_unified_gacha_v1(uuid,integer)','EXECUTE') then
  raise exception 'status RPC privilege leak';
 end if;
 raise notice 'Account status: 51 old receipts, exact copies/LR, dual sources, page compatibility, read-only preview, committed counter, replay, malformed history, role gates passed';
end$$;
rollback;
