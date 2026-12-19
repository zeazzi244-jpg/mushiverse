-- Starter draws never debit coin wallets. If enabled they share the same LR cap.
-- The edge rollout stays closed without MUSHIVERSE_STARTER_OPEN_AT.
begin;
create schema mushiverse_starter;
revoke all on schema mushiverse_starter from public, anon, authenticated;
grant usage on schema mushiverse_starter to service_role;
create table mushiverse_starter.receipts(
  user_id uuid primary key references auth.users(id) on delete cascade,
  draw_id uuid unique not null default pg_catalog.gen_random_uuid(),
  results jsonb not null check(jsonb_typeof(results)='array' and jsonb_array_length(results)=3),
  created_at timestamptz not null default now()
);
alter table mushiverse_starter.receipts enable row level security;
revoke all on mushiverse_starter.receipts from public, anon, authenticated, service_role;


create function mushiverse_starter.draw_v1(p_user_id uuid, p_can_claim boolean, p_claim boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_row mushiverse_starter.receipts%rowtype;
  v_cards jsonb := '[]'::jsonb;
  v_card jsonb;
  v_id integer;
  v_serial smallint;
  v_enabled boolean;
begin
  if p_user_id is null or p_can_claim is null or p_claim is null then
    raise exception 'invalid_starter_request';
  end if;
  if p_claim and p_can_claim then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('starter:'||p_user_id::text,0));
  end if;
  select * into v_row from mushiverse_starter.receipts where user_id=p_user_id;
  if not found then
    if not (p_claim and p_can_claim) then
      return pg_catalog.jsonb_build_object('ok',true,'eligible',p_can_claim,'draw',null);
    end if;
    -- Pick three distinct base N cards. LR can replace each at 0.01%.
    -- The same global row lock and gate as common draws preserve three serials.
    select distribution_enabled and issued<3 into v_enabled
      from public.albaseraph_inventory where singleton;
    for v_id in select id from pg_catalog.generate_series(1,100) as id
      order by pg_catalog.random() limit 3
    loop
      v_card:=pg_catalog.jsonb_build_object('card_id',v_id,'rarity','N');
      if v_enabled is true and public.secure_gacha_uniform()<0.0001 then
        update public.albaseraph_inventory set issued=issued+1
          where singleton and distribution_enabled and issued<3 returning issued into v_serial;
        if found then
          v_card:=pg_catalog.jsonb_build_object('card_id',101,'rarity','LR','edition',v_serial);
        end if;
      end if;
      v_cards := v_cards || pg_catalog.jsonb_build_array(v_card);
    end loop;
    insert into mushiverse_starter.receipts(user_id,results) values(p_user_id,v_cards)
      on conflict(user_id) do nothing returning * into v_row;
    if not found then
      select * into strict v_row from mushiverse_starter.receipts where user_id=p_user_id;
    end if;
  end if;
  return pg_catalog.jsonb_build_object('ok',true,'eligible',false,'draw',
    pg_catalog.jsonb_build_object('draw_id',v_row.draw_id,'draw_count',3,
      'coins_spent',0,'results',v_row.results,'created_at',v_row.created_at));
end;
$$;
revoke all on function mushiverse_starter.draw_v1(uuid,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function mushiverse_starter.draw_v1(uuid,boolean,boolean) to service_role;
create function public.starter_gacha_v1(p_user_id uuid,p_can_claim boolean,p_claim boolean)
returns jsonb language sql security invoker set search_path='' as $$
  select mushiverse_starter.draw_v1(p_user_id,p_can_claim,p_claim);
$$;
revoke all on function public.starter_gacha_v1(uuid,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.starter_gacha_v1(uuid,boolean,boolean) to service_role;
commit;
