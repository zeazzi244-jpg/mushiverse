-- ISOLATED ACCOUNT STATUS CANDIDATE ONLY: never apply to production.
begin;
do $$begin
 if current_database()<>'fixture' or current_user<>'fixture' or current_setting('mushiverse.fixture',true) is distinct from 'on' then
  raise exception 'disposable account status fixture required';
 end if;
end$$;

-- Reuse the current page RPC, preserving existing receipt pagination and keys.
alter function public.read_unified_gacha_v1(uuid,integer) set schema mv_pity_candidate;
alter function mv_pity_candidate.read_unified_gacha_v1(uuid,integer) rename to legacy_status_page;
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
create function public.read_unified_gacha_v1(p_user_id uuid,p_page integer)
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
revoke all on function public.read_unified_gacha_v1(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.read_unified_gacha_v1(uuid,integer) to service_role;
commit;
