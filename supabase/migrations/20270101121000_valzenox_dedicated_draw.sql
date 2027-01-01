-- One receipt per authorized single draw, including misses. Keep ordinary
-- gacha unchanged. The eventual payment RPC must call this in its transaction.
create table public.valzenox_draw_receipts (
  request_id uuid primary key,
  user_id uuid references auth.users(id) on delete set null,
  edition smallint unique references public.valzenox_editions(edition)
);
alter table public.valzenox_draw_receipts enable row level security;
revoke all on public.valzenox_draw_receipts from public, anon, authenticated, service_role;
revoke execute on function public.issue_valzenox(uuid,uuid) from service_role;

create function public.draw_valzenox(p_request_id uuid, p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  receipt public.valzenox_draw_receipts;
  serial smallint;
begin
  if p_request_id is null or p_user_id is null then
    raise exception 'missing draw parameters';
  end if;
  -- Serialize even losing attempts against the last available edition.
  lock table public.valzenox_editions in share row exclusive mode;
  select * into receipt from public.valzenox_draw_receipts where request_id = p_request_id;
  if found then
    if receipt.user_id is distinct from p_user_id then
      raise exception 'draw request conflict';
    end if;
    return pg_catalog.jsonb_build_object('ok',true,'edition',receipt.edition,'replayed',true);
  end if;
  if exists (select from public.valzenox_editions where edition = 3) then
    return '{"ok":false,"reason":"sold_out"}'::jsonb;
  end if;
  if public.secure_gacha_uniform() < 0.0001 then
    serial := public.issue_valzenox(p_request_id,p_user_id);
  end if;
  insert into public.valzenox_draw_receipts(request_id,user_id,edition)
    values(p_request_id,p_user_id,serial);
  return pg_catalog.jsonb_build_object('ok',true,'edition',serial,'replayed',false);
end;
$$;
revoke all on function public.draw_valzenox(uuid,uuid) from public, anon, authenticated, service_role;
-- Only callable by the owner of the future trusted payment transaction.
