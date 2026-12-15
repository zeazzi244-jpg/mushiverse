-- Staged migration: new server-earned coins and receipts.
-- Existing device balances/cards and paid Apple ledgers are not changed.
-- Apply only after integration tests and coordinated client/server rollout.
begin;

create table public.gacha_earned_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  bonus_day integer not null default 0 check (bonus_day between 0 and 365),
  streak integer not null default 0 check (streak >= 0),
  last_claim date
);
alter table public.gacha_earned_wallets enable row level security;
revoke all on public.gacha_earned_wallets from public, anon, authenticated, service_role;
grant select on public.gacha_earned_wallets to service_role;

create table public.gacha_earned_draws (
  draw_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  draw_count integer not null check (draw_count in (1,10)),
  coins_spent integer not null,
  results jsonb not null,
  created_at timestamptz not null default now(),
  check (coins_spent = case draw_count when 1 then 50 else 450 end),
  check (jsonb_typeof(results) = 'array' and jsonb_array_length(results) = draw_count)
);
create index gacha_earned_draws_owner_paging_idx on public.gacha_earned_draws(user_id,created_at desc,draw_id);
alter table public.gacha_earned_draws enable row level security;
revoke all on public.gacha_earned_draws from public, anon, authenticated, service_role;
grant select on public.gacha_earned_draws to service_role;

-- Only the authenticated Edge Function can identify the caller. There is no
-- import/balance parameter: device storage never qualifies for limited LR.
create function public.claim_earned_gacha_bonus_v1(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_wallet public.gacha_earned_wallets%rowtype;
  v_date date := (pg_catalog.now() at time zone 'Asia/Tokyo')::date;
  v_day integer;
  v_reward integer;
begin
  if p_user_id is null then raise exception 'invalid_user'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  insert into public.gacha_earned_wallets(user_id) values(p_user_id) on conflict do nothing;
  select * into strict v_wallet from public.gacha_earned_wallets where user_id=p_user_id for update;
  if v_wallet.last_claim >= v_date then
    return pg_catalog.jsonb_build_object('ok',true,'replayed',true,'reward',0,
      'free_balance',v_wallet.balance,'bonus_day',v_wallet.bonus_day,'streak',v_wallet.streak,'claimed',true);
  end if;
  v_day := v_wallet.bonus_day % 365 + 1;
  v_reward := case when v_day=365 then 30 when v_day%30=0 then 20 else 12 end;
  update public.gacha_earned_wallets set balance=balance+v_reward,bonus_day=v_day,
    streak=case when last_claim=v_date-1 then streak+1 else 1 end,last_claim=v_date
  where user_id=p_user_id returning * into v_wallet;
  return pg_catalog.jsonb_build_object('ok',true,'replayed',false,'reward',v_reward,
      'free_balance',v_wallet.balance,'bonus_day',v_wallet.bonus_day,'streak',v_wallet.streak,'claimed',true);
end;
$$;
revoke all on function public.claim_earned_gacha_bonus_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.claim_earned_gacha_bonus_v1(uuid) to service_role;

-- Read both ledgers in one snapshot. No credit, stock allocation or mutation.
create function public.read_unified_gacha_v1(p_user_id uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
revoke all on function public.read_unified_gacha_v1(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.read_unified_gacha_v1(uuid,integer) to service_role;

-- Public-facing UI is common; source ledgers remain separate for refund audits.
-- Prefer earned coins for a complete draw, then delegate to unchanged paid RPC.
-- A single receipt ID is retried across both sources, so source changes never
-- cause a second debit or LR allocation. No partial cross-wallet debit.
create function public.draw_unified_gacha_v1(p_draw_id text,p_user_id uuid,p_count integer,p_paid_allowed boolean,p_receipt_only boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_cost integer;
 v_count integer;
 v_free bigint;
 v_paid bigint;
 v_result jsonb;
 v_results jsonb := '[]'::jsonb;
 v_card jsonb;
 v_roll double precision;
 v_rarity text;
 v_card_id integer;
 v_edition smallint;
 v_lr_enabled boolean;
 v_replayed boolean := false;
 v_i integer;
begin
 if p_user_id is null or p_draw_id is null or p_draw_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    or p_count is null or p_count not in (1,10) or p_receipt_only is null then raise exception 'invalid_draw'; end if;
 v_cost := case p_count when 1 then 50 else 450 end;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
 select draw_count,results into v_count,v_results from public.gacha_earned_draws where draw_id=p_draw_id and user_id=p_user_id;
 if not found then
   select draw_count,results into v_count,v_results from public.gacha_paid_draws where draw_id=p_draw_id and user_id=p_user_id;
 end if;
 if found then
   if v_count<>p_count then raise exception 'draw_count_mismatch'; end if;
   v_replayed := true;
 elsif p_receipt_only then
   return pg_catalog.jsonb_build_object('ok',false,'reason','draw_receipt_not_found');
 else
   if exists(select 1 from public.gacha_earned_draws where draw_id=p_draw_id)
      or exists(select 1 from public.gacha_paid_draws where draw_id=p_draw_id) then raise exception 'draw_id_already_used'; end if;
   select balance into v_free from public.gacha_earned_wallets where user_id=p_user_id for update;
   if coalesce(v_free,0)>=v_cost then
     v_results := '[]'::jsonb;
     select distribution_enabled and issued<3 into v_lr_enabled from public.albaseraph_inventory where singleton;
     for v_i in 1..p_count loop
       v_roll := public.secure_gacha_uniform();
       v_rarity := case when v_roll<0.001 then 'SSR' when v_roll<0.02 then 'SR' when v_roll<0.20 then 'R' else 'N' end;
       v_card_id := 1+pg_catalog.floor(public.secure_gacha_uniform()*100)::integer;
       v_card := pg_catalog.jsonb_build_object('card_id',v_card_id,'rarity',v_rarity);
       -- Identical to the existing purchased draw: 80% N * 0.000125 = 0.01%.
       -- Same global row/transaction as paid draws; serial is unique and <=3.
       if v_lr_enabled is true and v_rarity='N' and public.secure_gacha_uniform()<0.000125 then
         update public.albaseraph_inventory set issued=issued+1
         where singleton and distribution_enabled and issued<3 returning issued into v_edition;
         if found then
           v_card := pg_catalog.jsonb_build_object('card_id',101,'rarity','LR','edition',v_edition);
         end if;
       end if;
       v_results := v_results || pg_catalog.jsonb_build_array(v_card);
     end loop;
     update public.gacha_earned_wallets set balance=balance-v_cost where user_id=p_user_id;
     insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results)
       values(p_draw_id,p_user_id,p_count,v_cost,v_results);
   elsif p_paid_allowed is true then
     v_result := public.draw_with_purchased_gacha_coins_and_lr(p_draw_id,p_user_id,p_count);
     if (v_result->>'ok')::boolean is distinct from true then return v_result; end if;
     v_results := v_result->'results';
     v_replayed := coalesce((v_result->>'replayed')::boolean,false);
   else
     return pg_catalog.jsonb_build_object('ok',false,'reason','insufficient_balance');
   end if;
 end if;
 select balance into v_free from public.gacha_earned_wallets where user_id=p_user_id;
 select balance into v_paid from public.gacha_coin_wallets where user_id=p_user_id;
 return pg_catalog.jsonb_build_object('ok',true,'replayed',v_replayed,'draw_id',p_draw_id,
    'results',v_results,'free_balance',coalesce(v_free,0),'paid_balance',coalesce(v_paid,0));
end;
$$;
revoke all on function public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean) to service_role;

commit;
