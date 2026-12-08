-- Keep the original count for old app builds. New builds use a separate score
-- on the same opt-in row, so leaving the ranking removes both scores.
-- No backfill: a first-100 score must not be presented as the full collection.
begin;

alter table public.gacha_collection_leaderboard
  add column catalogue_unique_species integer,
  add column catalogue_total_species integer,
  add column catalogue_updated_at timestamptz,
  add constraint gacha_leaderboard_catalogue_score_valid check (
    (catalogue_unique_species is null and catalogue_total_species is null and catalogue_updated_at is null)
    or
    (catalogue_unique_species is not null and catalogue_total_species is not null and catalogue_updated_at is not null
      and catalogue_total_species > 0 and catalogue_unique_species between 0 and catalogue_total_species)
  );

create index gacha_leaderboard_catalogue_rank_idx on public.gacha_collection_leaderboard
  (catalogue_total_species, catalogue_unique_species desc, catalogue_updated_at, user_id)
  where catalogue_total_species is not null;

commit;
