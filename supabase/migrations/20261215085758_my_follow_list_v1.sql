create function public.my_follow_list_v1(expected_owner uuid, direction text, page_offset integer)
returns table(peer_id uuid, display_name text)
language sql stable security invoker set search_path = ''
as $$
  select edge.peer_id, p.display_name
  from (
    select f.follower_id as peer_id, f.created_at
    from public.user_follows f
    where direction='followers' and f.followed_id=(select auth.uid())
    union all
    select f.followed_id, f.created_at
    from public.user_follows f
    where direction='following' and f.follower_id=(select auth.uid())
  ) edge
  left join public.gacha_collection_leaderboard p on p.user_id=edge.peer_id
  where expected_owner=(select auth.uid()) and page_offset>=0
  order by edge.created_at desc,edge.peer_id
  limit 51 offset greatest(page_offset,0)
$$;
revoke all on function public.my_follow_list_v1(uuid,text,integer) from public,anon;
grant execute on function public.my_follow_list_v1(uuid,text,integer) to authenticated;
