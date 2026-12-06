-- Isolate LR issuance from paid-wallet and storefront gates; default OFF.
alter table public.albaseraph_inventory
  add column distribution_enabled boolean not null default false;

create function public.read_albaseraph_stock()
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object(
    'enabled', distribution_enabled, 'issued', issued, 'remaining', 3 - issued, 'cap', 3
  )
  from public.albaseraph_inventory
  where singleton;
$function$;

revoke all on function public.read_albaseraph_stock() from public, anon, authenticated;
grant execute on function public.read_albaseraph_stock() to service_role;

-- Use the existing cryptographic uniform sampler for limited-edition LR draws.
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
$function$
;
