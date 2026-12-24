-- PvP v1 atomic lobby operations. Migration only; do not deploy until reviewed.
-- Only authenticated non-anonymous players can call these functions.
create or replace function public.pvp_join_random_v1()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  matched uuid;
begin
  if uid is null or (select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) then
    raise exception 'account_required';
  end if;
  -- Serialize requests per player to prevent duplicate queues from simultaneous taps.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 937));
  if exists (
    select 1 from public.pvp_matches
    where (player_one=uid or player_two=uid)
      and status in ('waiting','ready','playing') and expires_at>now()
  ) then raise exception 'already_in_match'; end if;
  select id into matched from public.pvp_matches
  where mode='random' and status='waiting' and player_one<>uid
    and player_two is null and expires_at>now()
  order by created_at, id
  for update skip locked limit 1;
  if matched is not null then
    update public.pvp_matches
    set player_two=uid,status='ready',updated_at=now(),
      expires_at=now()+interval '10 minutes'
    where id=matched;
    return matched;
  end if;
  insert into public.pvp_matches(mode,player_one)
  values ('random',uid) returning id into matched;
  return matched;
end $$;

create or replace function public.pvp_join_friend_v1(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  matched uuid;
begin
  if uid is null or (select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) then
    raise exception 'account_required';
  end if;
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{6}$' then
    raise exception 'invalid_room_code';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 937));
  if exists (
    select 1 from public.pvp_matches
    where (player_one=uid or player_two=uid)
      and status in ('waiting','ready','playing') and expires_at>now()
  ) then raise exception 'already_in_match'; end if;
  select id into matched from public.pvp_matches
  where mode='friend' and room_code=p_code and status='waiting'
    and player_one<>uid and player_two is null and expires_at>now()
  for update skip locked;
  if matched is null then raise exception 'room_unavailable'; end if;
  update public.pvp_matches
  set player_two=uid,status='ready',updated_at=now(),
    expires_at=now()+interval '10 minutes'
  where id=matched;
  return matched;
end $$;

revoke all on function public.pvp_join_random_v1() from public, anon;
revoke all on function public.pvp_join_friend_v1(text) from public, anon;
grant execute on function public.pvp_join_random_v1() to authenticated;
grant execute on function public.pvp_join_friend_v1(text) to authenticated;
-- No direct table privileges or pending opponent moves are exposed.
-- Server-side match resolution and room creation are intentionally not enabled yet.
