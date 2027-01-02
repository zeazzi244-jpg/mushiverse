-- Isolated candidate only. Never install in production without release approval.
-- A starter is an account-owned, durable card receipt, independent of coin/IAP
-- tables and ordinary draw receipts. The client reads this one receipt alongside
-- its existing inventory; only verified users after the rollout can acquire it.
begin;
create schema mushiverse_onboarding;
revoke all on schema mushiverse_onboarding from public, anon, authenticated, service_role;
create table mushiverse_onboarding.rollout (
  singleton boolean primary key check (singleton),
  starts_at timestamptz not null,
  enabled boolean not null default false
);
-- Installing the candidate does not authorize grants. An operator must explicitly
-- enable it and choose the cutover timestamp after release approval.
insert into mushiverse_onboarding.rollout(singleton,starts_at,enabled) values (true, clock_timestamp(), false);
create table mushiverse_onboarding.partners (
  owner uuid primary key references auth.users(id) on delete cascade,
  -- Classic IDs 001..040 are all N in the existing catalogue.
  card_id text not null check (card_id ~ '^mv-classic-(00[1-9]|0[1-3][0-9]|040)$'),
  stage text not null default 'battle' check (stage in ('battle','invite','home')),
  granted_at timestamptz not null default clock_timestamp()
);
alter table mushiverse_onboarding.rollout enable row level security;
alter table mushiverse_onboarding.partners enable row level security;
revoke all on all tables in schema mushiverse_onboarding from public, anon, authenticated, service_role;

-- No caller-supplied user, card, rarity, reward amount or rollout timestamp.
-- Stage is only a UX/resume marker, not proof of a trusted battle result or
-- entitlement to any coin reward. The separately validated referral owns that.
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
    select 1 from auth.users u
    where u.id = account and u.is_anonymous is false
      and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
      and (u.banned_until is null or u.banned_until <= clock_timestamp())
  ) then return null; end if;

  -- Recover an existing grant regardless of rollout policy; only the initial
  -- INSERT checks the account creation time. No update or replay draws again.
  if action = 'resume' and exists (
    select 1 from auth.users u cross join mushiverse_onboarding.rollout r
    where u.id = account and r.enabled is true and u.created_at >= r.starts_at
  ) then
    insert into mushiverse_onboarding.partners(owner,card_id)
      values (account, 'mv-classic-' || pg_catalog.lpad((1 + pg_catalog.floor(pg_catalog.random()*40)::integer)::text,3,'0'))
      on conflict (owner) do nothing;
  end if;
  select * into partner from mushiverse_onboarding.partners where owner = account for update;
  if not found then return null; end if;

  -- Transitions are monotone and serialized by the existing receipt row.
  if (action = 'finish_battle' and partner.stage = 'battle')
    or (action = 'finish_invite' and partner.stage = 'invite') then
    update mushiverse_onboarding.partners set stage =
      case when action = 'finish_battle' then 'invite' else 'home' end
      where owner = account returning * into partner;
  end if;
  return pg_catalog.jsonb_build_object('cardId',partner.card_id,'rarity','N','stage',partner.stage);
end;
$$;
revoke all on function public.first_partner_v1(text) from public, anon, service_role;
grant execute on function public.first_partner_v1(text) to authenticated;
commit;
