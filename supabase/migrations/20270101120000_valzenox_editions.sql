-- Permanent issuance receipts. Account removal must never make a serial reusable.
create table public.valzenox_editions (
  edition smallint primary key check (edition between 1 and 3),
  request_id uuid not null unique,
  user_id uuid references auth.users(id) on delete set null
);

alter table public.valzenox_editions enable row level security;
revoke all on public.valzenox_editions from public, anon, authenticated, service_role;
grant select (edition, user_id) on public.valzenox_editions to authenticated;
create policy valzenox_holder on public.valzenox_editions
  for select to authenticated using (user_id = (select auth.uid()));

create function public.issue_valzenox(p_request_id uuid, p_user_id uuid)
returns smallint
language plpgsql security definer set search_path = ''
as $$
declare
  receipt public.valzenox_editions;
  next_edition smallint;
begin
  if p_request_id is null or p_user_id is null then
    raise exception 'missing issuance parameters';
  end if;
  lock table public.valzenox_editions in share row exclusive mode;
  select * into receipt from public.valzenox_editions where request_id = p_request_id;
  if found then
    if receipt.user_id is distinct from p_user_id then
      raise exception 'issuance request conflict';
    end if;
    return receipt.edition;
  end if;
  select coalesce(max(edition), 0) + 1 into next_edition from public.valzenox_editions;
  if next_edition > 3 then
    return null;
  end if;
  insert into public.valzenox_editions (edition, request_id, user_id)
    values (next_edition, p_request_id, p_user_id);
  return next_edition;
end;
$$;

revoke all on function public.issue_valzenox(uuid, uuid) from public, anon, authenticated;
grant execute on function public.issue_valzenox(uuid, uuid) to service_role;
