-- Install only in the isolated tutorial environment until release approval.
begin;
create schema mushiverse_onboarding;
revoke all on schema mushiverse_onboarding from public, anon, authenticated;
create table mushiverse_onboarding.rollout (
  singleton boolean primary key check (singleton),
  starts_at timestamptz not null
);
insert into mushiverse_onboarding.rollout values (true, clock_timestamp());
create table mushiverse_onboarding.partners (
  owner uuid primary key references auth.users(id) on delete cascade,
  card_id text not null,
  stage text not null default 'battle' check (stage in ('battle','invite','home'))
);
alter table mushiverse_onboarding.partners enable row level security;
revoke all on all tables in schema mushiverse_onboarding from public, anon, authenticated;

-- No caller-supplied user, card, rarity, reward amount or rollout timestamp.
create function public.first_partner_v1(action text default 'resume') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  partner mushiverse_onboarding.partners%rowtype;
begin
  if account is null then raise exception 'authentication_required'; end if;
  if action is null or action not in ('resume','finish_battle','finish_invite') then
    raise exception 'invalid_action';
  end if;
  if not exists (
    select 1 from auth.users u cross join mushiverse_onboarding.rollout r
    where u.id = account and u.created_at >= r.starts_at and u.is_anonymous is false
      and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  ) then return null; end if;
  if action = 'resume' then
    insert into mushiverse_onboarding.partners(owner,card_id)
      values (account, 'mv-classic-' || pg_catalog.lpad((1 + pg_catalog.floor(pg_catalog.random()*12)::integer)::text,3,'0'))
      on conflict (owner) do nothing;
  end if;
  select * into strict partner from mushiverse_onboarding.partners where owner = account for update;
  if (action = 'finish_battle' and partner.stage = 'battle')
    or (action = 'finish_invite' and partner.stage = 'invite') then
    update mushiverse_onboarding.partners set stage =
      case when action = 'finish_battle' then 'invite' else 'home' end
      where owner = account returning * into partner;
  end if;
  return pg_catalog.jsonb_build_object('cardId',partner.card_id,'rarity','N','stage',partner.stage);
end;
$$;
revoke all on function public.first_partner_v1(text) from public, anon;
grant execute on function public.first_partner_v1(text) to authenticated;
commit;
