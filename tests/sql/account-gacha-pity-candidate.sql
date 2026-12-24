-- ISOLATED ENGINE PROTOTYPE ONLY; NOT A SUPABASE MIGRATION.
-- Requires the disposable unified-earned-gacha bootstrap and explicit opt-in.
-- No production credentials/rows/config are accepted or read.
begin;
do $$begin
 if current_database() <> 'fixture' or current_user <> 'fixture'
   or current_setting('mushiverse.fixture',true) is distinct from 'on' then
   raise exception 'disposable account pity fixture required';
 end if;
end$$;
create schema mv_pity_candidate;
revoke all on schema mv_pity_candidate from public,anon,authenticated,service_role;

create table mv_pity_candidate.counters(
 user_id uuid primary key references auth.users(id) on delete cascade,
 sr_drought integer not null check(sr_drought between 0 and 29),
 ssr_drought integer not null check(ssr_drought between 0 and 99),
 new_draws bigint not null default 0 check(new_draws>=0),
 check(sr_drought<=ssr_drought)
);
alter table mv_pity_candidate.counters enable row level security;
revoke all on mv_pity_candidate.counters from public,anon,authenticated,service_role;

-- Older text draw IDs are unchanged; canonicalize UUID spelling so case
-- cannot bypass cross-wallet idempotency on any newly created receipt.
create function mv_pity_candidate.receipt_key(id text) returns text
language sql immutable strict set search_path='' as $$
 select case when id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then pg_catalog.lower(id) else id end
$$;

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
  where j.value->>'rarity' is null or j.value->>'rarity' not in('N','R','SR','SSR','LR')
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
  or p_paid_allowed is null or p_receipt_only is null or p_route not in('unified','paid') or p_route is null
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
  if not found then
    select * into strict inherited from mv_pity_candidate.count_history(p_user_id);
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
   if lr_enabled is true and rarity='N' and public.secure_gacha_uniform()<0.000125 then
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
 end if;
 select balance into free_coins from public.gacha_earned_wallets where user_id=p_user_id;
 select balance into paid_coins from public.gacha_coin_wallets where user_id=p_user_id;
 return pg_catalog.jsonb_build_object('ok',true,'replayed',matches=1,'draw_id',key,'results',cards,
  'free_balance',coalesce(free_coins,0),'paid_balance',coalesce(paid_coins,0),'balance',coalesce(paid_coins,0));
end$$;

-- Fixture replacements ONLY. Production Edge authentication/billing rollout
-- must be reviewed separately before converting this prototype to a migration.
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
 select mv_pity_candidate.draw(p_draw_id,p_user_id,p_count,true,false,'paid')
$$;
revoke all on all functions in schema mv_pity_candidate from public,anon,authenticated,service_role;
revoke all on function public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean) to service_role;
revoke all on function public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer) to service_role;
revoke all on function public.draw_with_purchased_gacha_coins(text,uuid,integer) from public,anon,authenticated,service_role;
commit;
