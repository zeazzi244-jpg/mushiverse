-- Authorized read-only aggregate scan; no user IDs, receipts, balances or secrets returned.
-- Run on a transactionally consistent snapshot. A nonzero invalid/duplicate count or
-- mismatched LR stock is a deployment STOP. A zero count cannot prove history retention.
begin transaction isolation level repeatable read read only;
set local statement_timeout='30s';
set local search_path=pg_catalog;
with history as (
 select draw_id,user_id,draw_count,coins_spent,results from public.gacha_earned_draws
 union all select draw_id,user_id,draw_count,coins_spent,results from public.gacha_paid_draws
), canonical as (
 select case when draw_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then lower(draw_id) else draw_id end as key from history
), items as (
 select j.value as card from history h cross join lateral jsonb_array_elements(case when jsonb_typeof(h.results)='array' then h.results else '[]'::jsonb end) j
), stock as (
 select count(*) as rows,coalesce(min(issued),-1) as issued from public.albaseraph_inventory where singleton
), serials as (
 select count(*) as rows,count(distinct card->>'edition') as unique_count,coalesce(array_agg(card->>'edition' order by card->>'edition'),'{}'::text[]) as ids
 from items where card->>'rarity'='LR'
)
select jsonb_build_object(
 'receipt_count',(select count(*) from history),
 'invalid_receipts',(select count(*) from history where draw_count not in(1,10) or coins_spent<>case draw_count when 1 then 50 else 450 end or case when jsonb_typeof(results)='array' then jsonb_array_length(results)<>draw_count else true end),
 'duplicate_receipt_keys',(select count(*) from (select key from canonical group by key having count(*)>1) d),
 'invalid_cards',(select count(*) from items where not coalesce(jsonb_typeof(card)='object' and jsonb_typeof(card->'card_id')='number' and ((card->>'rarity' in('N','R','SR','SSR') and card->>'card_id'~'^([1-9]|[1-9][0-9]|100)$' and not(card?'edition')) or (card->>'rarity'='LR' and card->>'card_id'='101' and jsonb_typeof(card->'edition')='number' and card->>'edition' in('1','2','3'))),false)),
 'stock_rows',stock.rows,'stock_issued',stock.issued,'lr_receipt_count',serials.rows,
 'lr_unique_serial_count',serials.unique_count,
 'lr_matches_stock',(stock.rows=1 and stock.issued between 0 and 3 and serials.rows=stock.issued and serials.unique_count=stock.issued and serials.ids=coalesce((select array_agg(i::text order by i) from generate_series(1,stock.issued) i),'{}'::text[]))
) from stock,serials;
select
 to_regprocedure('public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean)') is not null as unified_rpc,
 to_regprocedure('public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer)') is not null as paid_rpc,
 to_regprocedure('public.draw_with_purchased_gacha_coins(text,uuid,integer)') is not null as underlying_rpc,
 to_regprocedure('public.read_unified_gacha_v1(uuid,integer)') is not null as status_rpc,
 to_regclass('public.apple_coin_refund_holds') is not null as refund_hold_table;
select p.proname,
 count(*) filter(where a.grantee=0) as public_grants,
 count(*) filter(where a.grantee='service_role'::regrole) as service_grants,
 count(*) filter(where a.grantee in('anon'::regrole,'authenticated'::regrole)) as client_grants,
 count(*) filter(where a.grantee<>0 and a.grantee<>p.proowner and a.grantee not in('anon'::regrole,'authenticated'::regrole,'service_role'::regrole)) as other_grants,
 bool_or(a.is_grantable and a.grantee='service_role'::regrole) as service_grant_option
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 where n.nspname='public' and p.proname in('draw_unified_gacha_v1','draw_with_purchased_gacha_coins','draw_with_purchased_gacha_coins_and_lr','read_unified_gacha_v1')
 group by p.proname order by p.proname;
rollback;
