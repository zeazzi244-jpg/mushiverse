-- Additive rollout candidate. Validate opt-in leaderboard visibility and client adoption
-- before any later restriction on raw relationship rows. This file changes no policies.
begin;
create function public.public_follow_counts_v1(profile uuid)
returns table (followers bigint, following bigint)
language sql stable security definer set search_path = ''
as $$
  select (select count(*) from public.user_follows f where f.followed_id = p.user_id),
         (select count(*) from public.user_follows f where f.follower_id = p.user_id)
  from public.gacha_collection_leaderboard p where p.user_id = profile
$$;
revoke all on function public.public_follow_counts_v1(uuid) from public;
grant execute on function public.public_follow_counts_v1(uuid) to anon, authenticated;
commit;
