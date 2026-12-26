-- REVIEW CANDIDATE -- NOT in supabase/migrations; no automatic deploy.
-- Execute only after approval, preflight, maintenance/quiescence, backups and parity review.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
set local search_path=pg_catalog;
do $$begin
 if current_setting('mushiverse.account_pity_apply',true) is distinct from 'approved' then raise exception 'explicit account pity migration approval required';end if;
end$$;
-- Quiescent rollout required. Locks intentionally fail fast rather than wait during live draws/refunds.
lock table public.gacha_earned_draws,public.gacha_paid_draws,public.albaseraph_inventory,public.gacha_earned_wallets,public.gacha_coin_wallets,public.apple_coin_refund_holds in share row exclusive mode;
do $$declare r jsonb;begin
 select (with history as (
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
) from stock,serials) into r;
 if (r->>'invalid_receipts')::bigint<>0 or (r->>'duplicate_receipt_keys')::bigint<>0 or (r->>'invalid_cards')::bigint<>0 or r->>'lr_matches_stock' is distinct from 'true' then raise exception 'account_pity_preflight_failed';end if;
end$$;
create schema mv_pity_candidate;
-- Retain exact pre-migration definitions for a no-new-draw rollback only.
create table mv_pity_candidate.prior_definitions(signature text primary key, definition text not null, original_acl aclitem[],original_owner oid not null);
alter table mv_pity_candidate.prior_definitions enable row level security;
revoke all on mv_pity_candidate.prior_definitions from public,anon,authenticated,service_role;
insert into mv_pity_candidate.prior_definitions
select signature,pg_catalog.pg_get_functiondef(p.oid),p.proacl,p.proowner
from unnest(array['public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean)','public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer)','public.draw_with_purchased_gacha_coins(text,uuid,integer)','public.read_unified_gacha_v1(uuid,integer)']) signature
join pg_catalog.pg_proc p on p.oid=signature::regprocedure;


revoke all on schema mv_pity_candidate from public,anon,authenticated,service_role;
-- Production observed service-only RPCs. Keep their exact ACLs and owners.
do $$begin
 if (select count(*) from mv_pity_candidate.prior_definitions)<>4 or exists(
   select 1 from mv_pity_candidate.prior_definitions f where
    has_function_privilege('anon',f.signature,'EXECUTE') or has_function_privilege('authenticated',f.signature,'EXECUTE')
    or not has_function_privilege('service_role',f.signature,'EXECUTE')
    or exists(select 1 from aclexplode(coalesce(f.original_acl,acldefault('f',f.original_owner))) a
      where a.grantee<>f.original_owner and (a.grantee<>'service_role'::regrole or a.is_grantable))
 ) then raise exception 'account_pity_acl_review_required';end if;
end$$;


create table mv_pity_candidate.counters(
 user_id uuid primary key references auth.users(id) on delete cascade,
 sr_drought integer not null check(sr_drought between 0 and 29),
 ssr_drought integer not null check(ssr_drought between 0 and 99),
 new_draws bigint not null default 0 check(new_draws>=0),
 check(sr_drought<=ssr_drought)
);
alter table mv_pity_candidate.counters enable row level security;
revoke all on mv_pity_candidate.counters from public,anon,authenticated,service_role;
create table mv_pity_candidate.deployment_state(singleton boolean primary key check(singleton),first_draw_committed boolean not null default false);
alter table mv_pity_candidate.deployment_state enable row level security;
insert into mv_pity_candidate.deployment_state(singleton) values(true);
revoke all on mv_pity_candidate.deployment_state from public,anon,authenticated,service_role;


-- Older text draw IDs are unchanged; canonicalize UUID spelling so case
-- cannot bypass cross-wallet idempotency on any newly created receipt.
create function mv_pity_candidate.receipt_key(id text) returns text
language sql immutable strict set search_path='' as $$
 select case when id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then pg_catalog.lower(id) else id end
$$;

-- Indexed canonical lookups; indexes preserve all original receipts and IDs.
create index mv_earned_draw_receipt_key_idx on public.gacha_earned_draws(mv_pity_candidate.receipt_key(draw_id));
create index mv_paid_draw_receipt_key_idx on public.gacha_paid_draws(mv_pity_candidate.receipt_key(draw_id));
create function mv_pity_candidate.count_history(owner_id uuid)
returns table(sr integer,ssr integer)
language plpgsql stable set search_path='' as $$
declare invalid boolean; duplicate boolean;
begin
 -- Complete stored server receipts only, never timestamps/UUID sorting,
 -- device-local or starter cards. Keep the provable minimum over all
 -- possible receipt orders, since order inside a single receipt is exact.
 with history as (
  select draw_id,draw_count,results from public.gacha_earned_draws where user_id=owner_id
  union all select draw_id,draw_count,results from public.gacha_paid_draws where user_id=owner_id
 )
 select exists(select 1 from history h
  where h.draw_count not in(1,10) or
   case when pg_catalog.jsonb_typeof(h.results)='array' then pg_catalog.jsonb_array_length(h.results)<>h.draw_count else true end
  ),exists(select 1 from history group by mv_pity_candidate.receipt_key(draw_id) having count(*)>1)
 into invalid,duplicate;
 if invalid or duplicate then raise exception 'pity_history_unverified'; end if;
 if exists(
  select 1 from (
   select results from public.gacha_earned_draws where user_id=owner_id
   union all select results from public.gacha_paid_draws where user_id=owner_id
  ) h cross join lateral pg_catalog.jsonb_array_elements(h.results) j
  where not coalesce(pg_catalog.jsonb_typeof(j.value)='object' and
 pg_catalog.jsonb_typeof(j.value->'card_id')='number' and (
 (j.value->>'rarity' in('N','R','SR','SSR') and j.value->>'card_id'~'^([1-9]|[1-9][0-9]|100)$' and not (j.value?'edition'))
 or (j.value->>'rarity'='LR' and j.value->>'card_id'='101' and pg_catalog.jsonb_typeof(j.value->'edition')='number' and j.value->>'edition' in('1','2','3'))),false)
 ) then raise exception 'pity_history_unverified';end if;
 if exists(
  select 1 from (
   select results from public.gacha_earned_draws where user_id=owner_id
   union all select results from public.gacha_paid_draws where user_id=owner_id
  ) h cross join lateral pg_catalog.jsonb_array_elements(h.results) j
  where j.value->>'rarity'='LR' group by j.value->>'edition' having count(*)>1
 ) then raise exception 'pity_history_unverified';end if;
 -- If a receipt has a qualifying card, the last matching card inside
 -- that receipt proves only the number of subsequent cards in that receipt.
 -- The minimum across all qualifying receipts is safe irrespective of their
 -- chronological order. If none qualify, all known draws can be counted.
 return query
 with history as(
  select draw_id,draw_count,results from public.gacha_earned_draws where user_id=owner_id
  union all select draw_id,draw_count,results from public.gacha_paid_draws where user_id=owner_id
 ), stats as(
  select h.draw_id,h.draw_count,
   max(j.ord) filter(where j.value->>'rarity' in('SR','SSR','LR')) as last_sr,
   max(j.ord) filter(where j.value->>'rarity' in('SSR','LR')) as last_ssr
  from history h cross join lateral pg_catalog.jsonb_array_elements(h.results) with ordinality j(value,ord)
  group by h.draw_id,h.draw_count
 )
 select least(29,coalesce(min(draw_count-last_sr),sum(draw_count),0))::integer,
        least(99,coalesce(min(draw_count-last_ssr),sum(draw_count),0))::integer
 from stats;
end$$;

create function mv_pity_candidate.draw(
 p_draw_id text,p_user_id uuid,p_count integer,p_paid_allowed boolean,
 p_receipt_only boolean,p_route text)
returns jsonb
language plpgsql set search_path='' as $$
declare key text; cost integer; matches integer; old record; free_coins bigint; paid_coins bigint;
 source text; counter mv_pity_candidate.counters%rowtype; inherited record; cards jsonb:='[]'::jsonb;
 card jsonb; roll double precision; rarity text; card_id integer; serial smallint; lr_enabled boolean; i integer;
begin
 if p_draw_id is null or p_user_id is null or p_count is null or p_count not in(1,10)
  or p_paid_allowed is null or p_receipt_only is null or p_route not in('unified','paid','paid_base') or p_route is null
  or length(p_draw_id) not between 8 and 120 then raise exception 'invalid_draw';end if;
 if p_route='unified' and p_draw_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then raise exception 'invalid_draw';end if;
 key:=mv_pity_candidate.receipt_key(p_draw_id);
 cost:=case p_count when 1 then 50 else 450 end;
 -- Serialize an ID across all account/source routes; all candidate wrappers
 -- acquire these two locks in this order. User lock matches refund logic.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mv-receipt:'||key,20261224));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
 select count(*) into matches from (
  select draw_id from public.gacha_earned_draws where mv_pity_candidate.receipt_key(draw_id)=key
  union all select draw_id from public.gacha_paid_draws where mv_pity_candidate.receipt_key(draw_id)=key
 ) q;
 if matches>1 then raise exception 'draw_id_history_conflict';end if;
 if matches=1 then
  select * into old from (
   select draw_id,user_id,draw_count,results from public.gacha_earned_draws where mv_pity_candidate.receipt_key(draw_id)=key
   union all select draw_id,user_id,draw_count,results from public.gacha_paid_draws where mv_pity_candidate.receipt_key(draw_id)=key
  ) q;
  if old.user_id<>p_user_id then raise exception 'draw_id_already_used';end if;
  if old.draw_count<>p_count then raise exception 'draw_count_mismatch';end if;
  if pg_catalog.jsonb_typeof(old.results) is distinct from 'array' or pg_catalog.jsonb_array_length(old.results)<>p_count then raise exception 'pity_history_unverified';end if;
  cards:=old.results;
 else
  if p_receipt_only then return pg_catalog.jsonb_build_object('ok',false,'reason','draw_receipt_not_found');end if;
  select balance into free_coins from public.gacha_earned_wallets where user_id=p_user_id for update;
  if p_route='unified' and coalesce(free_coins,0)>=cost then source:='earned';
  elsif p_paid_allowed then
   if exists(select 1 from public.apple_coin_refund_holds where user_id=p_user_id) then raise exception 'apple_refund_reconciliation_required';end if;
   select balance into paid_coins from public.gacha_coin_wallets where user_id=p_user_id for update;
   if coalesce(paid_coins,0)>=cost then source:='paid';end if;
  end if;
  if source is null then return pg_catalog.jsonb_build_object('ok',false,'reason','insufficient_balance');end if;
  -- Lazily initialize only after funding and idempotency are verified.
  select * into counter from mv_pity_candidate.counters where user_id=p_user_id for update;
  select * into strict inherited from mv_pity_candidate.count_history(p_user_id);
  if counter.user_id is null then
    insert into mv_pity_candidate.counters(user_id,sr_drought,ssr_drought)
      values(p_user_id,inherited.sr,inherited.ssr) returning * into counter;
  end if;
  select distribution_enabled and issued<3 into lr_enabled from public.albaseraph_inventory where singleton;
  for i in 1..p_count loop
   roll:=public.secure_gacha_uniform();
   rarity:=case when roll<0.001 then 'SSR' when roll<0.02 then 'SR' when roll<0.20 then 'R' else 'N' end;
   card_id:=1+pg_catalog.floor(public.secure_gacha_uniform()*100)::integer;
   card:=null;
   -- Keep the existing N-conditioned LR lottery before enforcing pity:
   -- unconditional maximum 80% * 0.000125 = 0.01%, same global stock lock.
   if p_route<>'paid_base' and lr_enabled is true and rarity='N' and public.secure_gacha_uniform()<0.000125 then
    update public.albaseraph_inventory set issued=issued+1
      where singleton and distribution_enabled and issued<3 returning issued into serial;
    if found then rarity:='LR';card:=pg_catalog.jsonb_build_object('card_id',101,'rarity','LR','edition',serial);end if;
   end if;
   if card is null then
    if counter.ssr_drought>=99 then rarity:='SSR';
    elsif counter.sr_drought>=29 and rarity in('N','R') then rarity:='SR';end if;
    card:=pg_catalog.jsonb_build_object('card_id',card_id,'rarity',rarity);
   end if;
   counter.sr_drought:=case when rarity in('SR','SSR','LR') then 0 else counter.sr_drought+1 end;
   counter.ssr_drought:=case when rarity in('SSR','LR') then 0 else counter.ssr_drought+1 end;
   counter.new_draws:=counter.new_draws+1;
   cards:=cards||pg_catalog.jsonb_build_array(card);
  end loop;
  if source='earned' then
   update public.gacha_earned_wallets set balance=balance-cost where user_id=p_user_id;
   insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values(key,p_user_id,p_count,cost,cards);
  else
   update public.gacha_coin_wallets set balance=balance-cost where user_id=p_user_id;
   insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results) values(key,p_user_id,p_count,cost,cards);
  end if;
  update mv_pity_candidate.counters set sr_drought=counter.sr_drought,ssr_drought=counter.ssr_drought,new_draws=counter.new_draws
   where user_id=p_user_id;
  update mv_pity_candidate.deployment_state set first_draw_committed=true where singleton and not first_draw_committed;
 end if;
 select balance into free_coins from public.gacha_earned_wallets where user_id=p_user_id;
 select balance into paid_coins from public.gacha_coin_wallets where user_id=p_user_id;
 return pg_catalog.jsonb_build_object('ok',true,'replayed',matches=1,'draw_id',p_draw_id,'results',cards,
  'free_balance',coalesce(free_coins,0),'paid_balance',coalesce(paid_coins,0),'balance',coalesce(paid_coins,0));
end$$;

-- Same RPC signatures and keys; keep service-side authorization and legacy receipt aliases.
create or replace function public.draw_unified_gacha_v1(p_draw_id text,p_user_id uuid,p_count integer,p_paid_allowed boolean,p_receipt_only boolean default false)
returns jsonb language sql security definer set search_path='' as $$
 select mv_pity_candidate.draw(p_draw_id,p_user_id,p_count,p_paid_allowed,p_receipt_only,'unified')
$$;
create or replace function public.draw_with_purchased_gacha_coins_and_lr(p_draw_id text,p_user_id uuid,p_count integer)
returns jsonb language sql security definer set search_path='' as $$
 select mv_pity_candidate.draw(p_draw_id,p_user_id,p_count,true,false,'paid')
$$;
create or replace function public.draw_with_purchased_gacha_coins(p_draw_id text,p_user_id uuid,p_count integer)
returns jsonb language sql security definer set search_path='' as $$
 select mv_pity_candidate.draw(p_draw_id,p_user_id,p_count,true,false,'paid_base')
$$;
revoke all on all functions in schema mv_pity_candidate from public,anon,authenticated,service_role;

create function mv_pity_candidate.legacy_status_page(p_user_id uuid,p_page integer)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
 v_free public.gacha_earned_wallets%rowtype;
 v_paid bigint;
 v_rows jsonb;
 v_date date := (pg_catalog.now() at time zone 'Asia/Tokyo')::date;
begin
 if p_user_id is null or p_page is null or p_page not between 0 and 100 then raise exception 'invalid_status'; end if;
 select * into v_free from public.gacha_earned_wallets where user_id=p_user_id;
 select balance into v_paid from public.gacha_coin_wallets where user_id=p_user_id;
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(d) order by d.created_at desc,d.draw_id),'[]'::jsonb) into v_rows
 from (
   select * from (
     select draw_id,draw_count,coins_spent,results,created_at from public.gacha_earned_draws where user_id=p_user_id
     union all
     select draw_id,draw_count,coins_spent,results,created_at from public.gacha_paid_draws where user_id=p_user_id
   ) q order by created_at desc,draw_id offset p_page*50 limit 50
 ) d;
 return pg_catalog.jsonb_build_object('ok',true,'free_balance',coalesce(v_free.balance,0),
   'paid_balance',coalesce(v_paid,0),'bonus_day',coalesce(v_free.bonus_day,0),'streak',coalesce(v_free.streak,0),
   'claimed',coalesce(v_free.last_claim>=v_date,false),'draws',v_rows,
   'has_more',pg_catalog.jsonb_array_length(v_rows)=50,'page',p_page);
end;
$$;
revoke all on function mv_pity_candidate.legacy_status_page(uuid,integer) from public,anon,authenticated,service_role;

create function mv_pity_candidate.account_summary(owner_id uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare prior record; existing mv_pity_candidate.counters%rowtype; cards jsonb; serials jsonb;
begin
 -- count_history detects malformed receipt sizes and duplicated canonical IDs.
 -- Always validate it, even if already initialized, before summarizing ownership.
 select * into strict prior from mv_pity_candidate.count_history(owner_id);
 if exists (
  with history as (
   select results from public.gacha_earned_draws where user_id=owner_id
   union all select results from public.gacha_paid_draws where user_id=owner_id
  )
  select 1 from history h cross join lateral pg_catalog.jsonb_array_elements(h.results) j
  where not coalesce(
   pg_catalog.jsonb_typeof(j.value)='object' and pg_catalog.jsonb_typeof(j.value->'card_id')='number' and
   ((j.value->>'rarity') in('N','R','SR','SSR') and (j.value->>'card_id')~'^([1-9]|[1-9][0-9]|100)$'
      and not (j.value ? 'edition')
     or (j.value->>'rarity')='LR' and j.value->>'card_id'='101' and pg_catalog.jsonb_typeof(j.value->'edition')='number'
       and j.value->>'edition' in('1','2','3')),false)
 ) then raise exception 'account_inventory_unverified';end if;
 if exists (
  with history as (
   select results from public.gacha_earned_draws where user_id=owner_id
   union all select results from public.gacha_paid_draws where user_id=owner_id
  )
  select 1 from history h cross join lateral pg_catalog.jsonb_array_elements(h.results) j
  where j.value->>'rarity'='LR' group by j.value->>'edition' having count(*)>1
 ) then raise exception 'account_inventory_unverified';end if;
 -- Only immutable receipt-derived IDs; do not invent 101..400 assignments,
 -- and do not infer ownership from the balance or local legacy cards.
 with history as (
  select results from public.gacha_earned_draws where user_id=owner_id
  union all select results from public.gacha_paid_draws where user_id=owner_id
 ), items as (
  select j.value->>'rarity' as rarity,(j.value->>'card_id')::integer as card_id,j.value->'edition' as edition
  from history h cross join lateral pg_catalog.jsonb_array_elements(h.results) j
 ), totals as (
  select card_id,rarity,count(*) as copies from items where rarity<>'LR' group by card_id,rarity
 )
 select coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('card_id',card_id,'rarity',rarity,'copies',copies)
  order by card_id,rarity) from totals),'[]'::jsonb),
  coalesce((select pg_catalog.jsonb_agg(edition order by edition) from items where rarity='LR'),'[]'::jsonb)
 into cards,serials;
 select * into existing from mv_pity_candidate.counters where user_id=owner_id;
 if found then
  prior.sr:=existing.sr_drought;prior.ssr:=existing.ssr_drought;
 end if;
 return pg_catalog.jsonb_build_object('status','verified','owned_cards',cards,'lr_editions',serials,
 'pity',pg_catalog.jsonb_build_object('sr_remaining',30-prior.sr,'ssr_remaining',100-prior.ssr,
 'basis',case when existing.user_id is null then 'proven_history_lower_bound' else 'committed_counter' end));
end$$;

-- Additive, backward-compatible payload. Old page/legacy balance remains usable
-- even if a receipt has invalid history; do not return a pretend zero count.
create or replace function public.read_unified_gacha_v1(p_user_id uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare page_payload jsonb; summary jsonb;
begin
 page_payload:=mv_pity_candidate.legacy_status_page(p_user_id,p_page);
 begin
  summary:=mv_pity_candidate.account_summary(p_user_id);
 exception when raise_exception then
  if sqlerrm not in('account_inventory_unverified','pity_history_unverified') then raise;end if;
  summary:=pg_catalog.jsonb_build_object('status','unverified');
 end;
 return page_payload||pg_catalog.jsonb_build_object('account_summary',summary);
end$$;
revoke all on function mv_pity_candidate.account_summary(uuid) from public,anon,authenticated,service_role;

-- CREATE OR REPLACE preserves the observed production permission contract.
do $$begin
 if exists(select 1 from mv_pity_candidate.prior_definitions f join pg_proc p on p.oid=f.signature::regprocedure
  where p.proacl is distinct from f.original_acl or p.proowner<>f.original_owner) then raise exception 'account_pity_acl_drift';end if;
end$$;
commit;
