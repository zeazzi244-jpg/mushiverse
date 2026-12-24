-- PvP v1: authenticated friend room creation, atomic moves and private round reveal.
-- Pending moves remain inaccessible via table grants and are never returned by this API.
create or replace function public.pvp_create_friend_v1(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); mid uuid;
begin
  if uid is null or (select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) then raise exception 'account_required'; end if;
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{6}$' then raise exception 'invalid_room_code'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,937));
  if exists(select 1 from public.pvp_matches where (player_one=uid or player_two=uid)
    and status in ('waiting','ready','playing') and expires_at>now()) then raise exception 'already_in_match'; end if;
  insert into public.pvp_matches(mode,room_code,player_one)
  values ('friend',p_code,uid) returning id into mid;
  return mid;
end $$;

-- Both participants submit exactly one move each; no move values are returned.
-- Round initialization and damage settlement are reserved for a trusted server.
create or replace function public.pvp_submit_move_v1(p_match uuid,p_round integer,p_move text)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); m public.pvp_matches%rowtype; r public.pvp_rounds%rowtype;
begin
  if uid is null or (select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) then raise exception 'account_required'; end if;
  if p_move not in ('rock','paper','scissors') or p_round is null or p_round<1 then raise exception 'invalid_move'; end if;
  select * into m from public.pvp_matches where id=p_match for update;
  if not found or uid not in (m.player_one,m.player_two) then raise exception 'match_unavailable'; end if;
  if m.status <> 'playing' or m.round_number <> p_round or m.expires_at <= now() then raise exception 'match_not_playing'; end if;
  select * into r from public.pvp_rounds where match_id=p_match and round_number=p_round for update;
  if not found or r.resolved_at is not null or r.deadline_at <= now() then raise exception 'round_closed'; end if;
  if uid=m.player_one then
    if r.player_one_move is not null then raise exception 'already_submitted'; end if;
    update public.pvp_rounds set player_one_move=p_move where match_id=p_match and round_number=p_round;
  else
    if r.player_two_move is not null then raise exception 'already_submitted'; end if;
    update public.pvp_rounds set player_two_move=p_move where match_id=p_match and round_number=p_round;
  end if;
  return 'locked';
end $$;

-- Safe participant snapshot; never returns either move until a trusted settlement
-- sets resolved_at. Do not use client timestamps as authority.
create or replace function public.pvp_status_v1(p_match uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); m public.pvp_matches%rowtype; r public.pvp_rounds%rowtype;
begin
  if uid is null then raise exception 'account_required'; end if;
  select * into m from public.pvp_matches where id=p_match;
  if not found or uid not in (m.player_one,m.player_two) then raise exception 'match_unavailable'; end if;
  select * into r from public.pvp_rounds where match_id=p_match and round_number=m.round_number;
  return pg_catalog.jsonb_build_object(
    'matchId',m.id,'mode',m.mode,'status',m.status,'round',m.round_number,
    'yourSeat',case when uid=m.player_one then 1 else 2 end,
    'opponentReady',m.player_two is not null,'yourHp',case when uid=m.player_one then m.player_one_hp else m.player_two_hp end,
    'opponentHp',case when uid=m.player_one then m.player_two_hp else m.player_one_hp end,
    'deadline',r.deadline_at,'yourMoveLocked',case when uid=m.player_one then r.player_one_move is not null else r.player_two_move is not null end,
    'opponentMoveLocked',case when uid=m.player_one then r.player_two_move is not null else r.player_one_move is not null end,
    'revealed',r.resolved_at is not null,
    'yourMove',case when r.resolved_at is null then null when uid=m.player_one then r.player_one_move else r.player_two_move end,
    'opponentMove',case when r.resolved_at is null then null when uid=m.player_one then r.player_two_move else r.player_one_move end
  );
end $$;

revoke all on function public.pvp_create_friend_v1(text) from public,anon;
revoke all on function public.pvp_submit_move_v1(uuid,integer,text) from public,anon;
revoke all on function public.pvp_status_v1(uuid) from public,anon;
grant execute on function public.pvp_create_friend_v1(text) to authenticated;
grant execute on function public.pvp_submit_move_v1(uuid,integer,text) to authenticated;
grant execute on function public.pvp_status_v1(uuid) to authenticated;
