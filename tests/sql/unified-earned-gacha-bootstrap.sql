-- Minimal disposable CI schema for the production-compatible paid RPC snapshot.
-- Never run on a live database. No real user data or credentials.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create table auth.users(id uuid primary key,aud text,role text,email text);
create table public.gacha_coin_wallets(user_id uuid primary key references auth.users(id),balance bigint not null default 0 check(balance>=0));
create table public.gacha_paid_draws(draw_id text primary key,user_id uuid not null references auth.users(id),draw_count integer not null check(draw_count in(1,10)),coins_spent integer not null check(coins_spent in(50,450)),results jsonb not null,created_at timestamptz not null default now());
create table public.apple_coin_refund_holds(user_id uuid not null references auth.users(id));
create table public.albaseraph_inventory(singleton boolean primary key check(singleton),issued smallint not null check(issued between 0 and 3),distribution_enabled boolean not null);
insert into public.albaseraph_inventory values(true,0,false);

CREATE OR REPLACE FUNCTION public.secure_gacha_uniform()
 RETURNS double precision
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  SELECT (
    (pg_catalog.get_byte(bytes,0)::numeric * 16777216 +
     pg_catalog.get_byte(bytes,1)::numeric * 65536 +
     pg_catalog.get_byte(bytes,2)::numeric * 256 +
     pg_catalog.get_byte(bytes,3)::numeric) / 4294967296::numeric
  )::double precision
  FROM (SELECT extensions.gen_random_bytes(4) AS bytes) crypto_source;
$function$;

CREATE OR REPLACE FUNCTION public.draw_with_purchased_gacha_coins(p_draw_id text, p_user_id uuid, p_count integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cost integer; v_balance bigint; v_results jsonb:='[]'::jsonb; v_i integer; v_roll double precision; v_rarity text; v_card integer; v_existing jsonb;
begin
 if p_user_id is null or p_draw_id is null or length(p_draw_id)<8 or length(p_draw_id)>120 or p_count not in (1,10) then raise exception 'invalid_draw'; end if;
 v_cost:=case p_count when 1 then 50 else 450 end;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
 select results into v_existing from public.gacha_paid_draws where draw_id=p_draw_id and user_id=p_user_id;
 if found then return pg_catalog.jsonb_build_object('ok',true,'replayed',true,'results',v_existing); end if;
 if exists (select 1 from public.apple_coin_refund_holds where user_id=p_user_id) then raise exception 'apple_refund_reconciliation_required'; end if;
 if exists(select 1 from public.gacha_paid_draws where draw_id=p_draw_id) then raise exception 'draw_id_already_used'; end if;
 select balance into v_balance from public.gacha_coin_wallets where user_id=p_user_id for update;
 if coalesce(v_balance,0)<v_cost then return pg_catalog.jsonb_build_object('ok',false,'reason','insufficient_balance'); end if;
 for v_i in 1..p_count loop
  v_roll:=public.secure_gacha_uniform();
  v_rarity:=case when v_roll<0.001 then 'SSR' when v_roll<0.02 then 'SR' when v_roll<0.20 then 'R' else 'N' end;
  v_card:=1+pg_catalog.floor(public.secure_gacha_uniform()*100)::integer;
  v_results:=v_results||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('card_id',v_card,'rarity',v_rarity));
 end loop;
 update public.gacha_coin_wallets set balance=balance-v_cost where user_id=p_user_id;
 insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results) values(p_draw_id,p_user_id,p_count,v_cost,v_results);
 return pg_catalog.jsonb_build_object('ok',true,'replayed',false,'results',v_results,'balance',v_balance-v_cost);
end $function$;

CREATE OR REPLACE FUNCTION public.draw_with_purchased_gacha_coins_and_lr(p_draw_id text, p_user_id uuid, p_count integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_draw jsonb;
  v_card jsonb;
  v_results jsonb := '[]'::jsonb;
  v_edition smallint;
  v_lr_enabled boolean;
begin
  if p_count is null then
    raise exception 'invalid_draw';
  end if;

  -- The existing RPC charges the wallet and holds the per-user transaction lock.
  -- The charge, any LR issuance, and the final draw receipt commit together.
  v_draw := public.draw_with_purchased_gacha_coins(p_draw_id, p_user_id, p_count);
  if not (v_draw->>'ok')::boolean or (v_draw->>'replayed')::boolean then
    return v_draw;
  end if;

  select distribution_enabled and issued < 3 into v_lr_enabled
  from public.albaseraph_inventory where singleton;
  if v_lr_enabled is distinct from true then return v_draw; end if;

  for v_card in
    select value from pg_catalog.jsonb_array_elements(v_draw->'results')
  loop
    -- N accounts for 80% of base results. 80% / 8000 = 0.01% per draw.
    -- Keep the SSR, SR and R rates intact; at sellout the base N result stands.
    if v_card->>'rarity' = 'N' and public.secure_gacha_uniform() < 0.000125 then
      update public.albaseraph_inventory
      set issued = issued + 1
      -- Check eligibility again under the same row lock as allocation.
      where singleton and distribution_enabled and issued < 3
      returning issued into v_edition;

      if found then
        v_card := pg_catalog.jsonb_build_object(
          'card_id', 101, 'rarity', 'LR', 'edition', v_edition
        );
      end if;
    end if;
    v_results := v_results || pg_catalog.jsonb_build_array(v_card);
  end loop;

  update public.gacha_paid_draws
  set results = v_results
  where draw_id = p_draw_id and user_id = p_user_id;

  return pg_catalog.jsonb_set(v_draw, '{results}', v_results);
end;
$function$;

CREATE OR REPLACE FUNCTION public.read_albaseraph_stock()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select pg_catalog.jsonb_build_object(
    'enabled', distribution_enabled, 'issued', issued, 'remaining', 3 - issued, 'cap', 3
  )
  from public.albaseraph_inventory
  where singleton;
$function$;
