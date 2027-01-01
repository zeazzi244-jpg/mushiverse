-- The normal receipt remains authoritative for price, cards and wallet source.
-- The banner adds a separately recorded LR award to a settled normal batch.
create table public.valzenox_batches (
  draw_id uuid primary key,
  editions smallint[] not null
);
alter table public.valzenox_batches enable row level security;
revoke all on public.valzenox_batches from public, anon, authenticated, service_role;

create function public.draw_valzenox_wallet_v1(p_draw_id text,p_user_id uuid,p_count integer,
  p_paid_allowed boolean,p_receipt_only boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  base jsonb;
  roll jsonb;
  awards smallint[] := '{}';
  i integer;
begin
  if p_count is null or p_count not in (1,10) or p_user_id is null or p_draw_id is null or p_receipt_only is null then
    raise exception 'invalid_draw';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  lock table public.valzenox_editions in share row exclusive mode;
  base := public.draw_unified_gacha_v1(p_draw_id,p_user_id,p_count,false,true);
  if (base->>'ok')::boolean then
    select editions into awards from public.valzenox_batches where draw_id=p_draw_id::uuid;
    if not found then raise exception 'banner_mismatch'; end if;
    return base || pg_catalog.jsonb_build_object('valzenox_editions',awards);
  end if;
  if p_receipt_only or base->>'reason' is distinct from 'draw_receipt_not_found' then return base; end if;
  if exists(select from public.valzenox_editions where edition=3) then
    return '{"ok":false,"reason":"sold_out"}'::jsonb;
  end if;
  base := public.draw_unified_gacha_v1(p_draw_id,p_user_id,p_count,p_paid_allowed,false);
  if (base->>'ok')::boolean is distinct from true then return base; end if;
  if (base->>'replayed')::boolean then raise exception 'banner_mismatch'; end if;
  for i in 1..p_count loop
    roll := public.draw_valzenox(pg_catalog.gen_random_uuid(),p_user_id);
    exit when roll->>'reason'='sold_out';
    if roll->>'edition' is not null then
      awards := pg_catalog.array_append(awards,(roll->>'edition')::smallint);
    end if;
  end loop;
  insert into public.valzenox_batches values(p_draw_id::uuid,awards);
  return base || pg_catalog.jsonb_build_object('valzenox_editions',awards);
end;
$$;
revoke all on function public.draw_valzenox_wallet_v1(text,uuid,integer,boolean,boolean)
 from public,anon,authenticated;
grant execute on function public.draw_valzenox_wallet_v1(text,uuid,integer,boolean,boolean) to service_role;
