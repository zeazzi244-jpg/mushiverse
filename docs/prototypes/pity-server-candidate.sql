-- MUSHIVERSE server-authoritative pity candidate (2026-12-21)
-- REVIEW ONLY. Not a migration. Never run this file against a hosted database.
-- This self-contained contract is intended only for a disposable PostgreSQL
-- instance with an independently seeded auth.users and anon/authenticated/
-- service_role roles. All changes in this file are rolled back.
begin;

do $guard$
begin
  if current_setting('mushiverse.pity_review', true) is distinct from 'isolated-test' then
    raise exception 'pity_review_requires_disposable_test_database';
  end if;
end
$guard$;

create schema mv_pity_candidate;
revoke all on schema mv_pity_candidate from public, anon, authenticated, service_role;

create table mv_pity_candidate.settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into mv_pity_candidate.settings(singleton,enabled) values(true,false);
alter table mv_pity_candidate.settings enable row level security;
revoke all on mv_pity_candidate.settings from public, anon, authenticated, service_role;

create table mv_pity_candidate.counters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sr_misses integer not null default 0 check(sr_misses between 0 and 29),
  ssr_misses integer not null default 0 check(ssr_misses between 0 and 99)
);
alter table mv_pity_candidate.counters enable row level security;
revoke all on mv_pity_candidate.counters from public, anon, authenticated, service_role;

-- Trusted RPC caller only. The caller must have acquired the shared per-user
-- transaction lock, checked both receipt tables, verified affordability, and
-- allocated any naturally occurring LR under the existing inventory lock.
-- Invoke exactly once for a NEW successful draw in the same transaction as
-- its wallet debit and final receipt. Never invoke for a replay, receipt-only
-- request, starter gift, failed draw or unverified client-provided outcome.
create function mv_pity_candidate.apply_draw(p_user_id uuid, p_natural jsonb)
returns jsonb
language plpgsql
security invoker
set search_path to ''
as $body$
declare
  v_enabled boolean;
  v_state mv_pity_candidate.counters%rowtype;
  v_card jsonb;
  v_rarity text;
  v_rank integer;
  v_results jsonb := '[]'::jsonb;
begin
  if p_user_id is null then raise exception 'invalid_pity_user'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  -- Activation is a server-side release decision; lock the flag for the draw.
  select enabled into v_enabled from mv_pity_candidate.settings where singleton for share;
  if v_enabled is distinct from true then
    return p_natural;
  end if;
  if pg_catalog.jsonb_typeof(p_natural) is distinct from 'array' then
    raise exception 'invalid_pity_results';
  end if;
  if pg_catalog.jsonb_array_length(p_natural) not in (1,10) then
    raise exception 'invalid_pity_results';
  end if;
  insert into mv_pity_candidate.counters(user_id) values(p_user_id)
  on conflict(user_id) do nothing;
  select * into strict v_state from mv_pity_candidate.counters where user_id=p_user_id for update;
  for v_card in select value from pg_catalog.jsonb_array_elements(p_natural)
  loop
    if pg_catalog.jsonb_typeof(v_card) is distinct from 'object' then
      raise exception 'invalid_pity_card';
    end if;
    v_rarity := v_card->>'rarity';
    v_rank := case v_rarity when 'N' then 0 when 'R' then 1 when 'SR' then 2 when 'SSR' then 3 when 'LR' then 4 else null end;
    if v_rank is null or pg_catalog.jsonb_typeof(v_card->'card_id') is distinct from 'number' then
      raise exception 'invalid_pity_card';
    end if;
    if v_rank=4 then
      if v_card->>'card_id' is distinct from '101'
        or pg_catalog.jsonb_typeof(v_card->'edition') is distinct from 'number'
        or (v_card->>'edition') not in ('1','2','3') then
        raise exception 'invalid_natural_lr';
      end if;
    else
      if (v_card->>'card_id') !~ '^(?:[1-9]|[1-9][0-9]|100)$' or v_card ? 'edition' then
        raise exception 'invalid_normal_card';
      end if;
    end if;
    -- Apply the minimum rarity AFTER the independent natural draw and any
    -- stock-verified LR. A natural LR is never changed or minted here.
    if v_state.ssr_misses=99 and v_rank<3 then
      v_rank:=3;
      v_card:=pg_catalog.jsonb_set(v_card,'{rarity}','"SSR"'::jsonb,false);
    elsif v_state.sr_misses=29 and v_rank<2 then
      v_rank:=2;
      v_card:=pg_catalog.jsonb_set(v_card,'{rarity}','"SR"'::jsonb,false);
    end if;
    v_state.sr_misses:=case when v_rank>=2 then 0 else v_state.sr_misses+1 end;
    v_state.ssr_misses:=case when v_rank>=3 then 0 else v_state.ssr_misses+1 end;
    v_results:=v_results||pg_catalog.jsonb_build_array(v_card);
  end loop;
  update mv_pity_candidate.counters set sr_misses=v_state.sr_misses,ssr_misses=v_state.ssr_misses
  where user_id=p_user_id;
  return v_results;
end;
$body$;
revoke all on function mv_pity_candidate.apply_draw(uuid,jsonb) from public, anon, authenticated, service_role;

-- Server-owned snapshot. Missing row means no qualifying draws since
-- activation, not a reconstructed historical count. No counter while off.
create function mv_pity_candidate.read_counter(p_user_id uuid)
returns jsonb
language plpgsql
stable security invoker
set search_path to ''
as $body$
declare v_state mv_pity_candidate.counters%rowtype;
begin
  if p_user_id is null then raise exception 'invalid_pity_user'; end if;
  if not exists(select 1 from mv_pity_candidate.settings where singleton and enabled) then
    return null;
  end if;
  select * into v_state from mv_pity_candidate.counters where user_id=p_user_id;
  return pg_catalog.jsonb_build_object('sr_remaining',30-coalesce(v_state.sr_misses,0),
    'ssr_remaining',100-coalesce(v_state.ssr_misses,0),'policy','sr30-ssr100-v1');
end;
$body$;
revoke all on function mv_pity_candidate.read_counter(uuid) from public, anon, authenticated, service_role;

-- Do not commit or activate. To exercise the helper in a disposable DB,
-- insert the separate fixture assertions BEFORE this rollback.
rollback;
