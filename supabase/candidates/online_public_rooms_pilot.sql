-- Isolated candidate; never auto-applied. Requires the existing pilot gates.
begin;
create table mushiverse_online_pilot.listed_rooms(
 room_id uuid primary key references mushiverse_online_v2.battle_rooms(id) on delete cascade
);
revoke all on mushiverse_online_pilot.listed_rooms from public,anon,authenticated,service_role;
create function mushiverse_online_pilot.directory_enabled() returns boolean
language sql stable set search_path='' as 'select false';
revoke all on function mushiverse_online_pilot.directory_enabled() from public,anon,authenticated,service_role;
alter function public.online_pilot_lobby_v1(text,integer,text) set schema mushiverse_online_pilot;
revoke all on function mushiverse_online_pilot.online_pilot_lobby_v1(text,integer,text) from public,anon,authenticated,service_role;
create function public.online_pilot_lobby_v1(p_action text,p_card integer default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; secret text; u uuid:=auth.uid();
begin
 if p_action in ('public-list','public-create','public-join') and not mushiverse_online_pilot.directory_enabled() then
  return '{"ok":false,"reason":"UNAVAILABLE"}';
 end if;
 if p_action='public-list' then
  if p_card is not null or p_code is not null or not mushiverse_online_pilot.consume(u) then return '{"ok":false}';end if;
  select coalesce(jsonb_agg(x.id order by x.expires_at,x.id),'[]') into result from
   (select r.id,r.expires_at from mushiverse_online_pilot.listed_rooms l join mushiverse_online_v2.battle_rooms r on r.id=l.room_id
    where r.status='waiting' and r.b is null and r.expires_at>clock_timestamp() and r.a<>u and mushiverse_online_pilot.pair_allowed(r.a,u)
    order by r.expires_at,r.id limit 30) x;
  return jsonb_build_object('ok',true,'rooms',result);
 elsif p_action='public-create' then
  if p_code is not null then return '{"ok":false}';end if;
  result:=mushiverse_online_pilot.online_pilot_lobby_v1('create',p_card,null);
  if result->>'ok'='true' then
   insert into mushiverse_online_pilot.listed_rooms values((result#>>'{room,id}')::uuid);
  end if;
  return result;
 elsif p_action='public-join' then
  select r.code into secret from mushiverse_online_pilot.listed_rooms l join mushiverse_online_v2.battle_rooms r on r.id=l.room_id
   where r.id::text=p_code and r.status='waiting' and r.b is null and r.expires_at>clock_timestamp() and mushiverse_online_pilot.pair_allowed(r.a,u);
  if secret is null then return '{"ok":false,"reason":"ROOM_UNAVAILABLE"}';end if;
  result:=mushiverse_online_pilot.online_pilot_lobby_v1('join',p_card,secret);
  if result->>'ok'='true' and result#>>'{room,id}' is distinct from p_code then raise exception 'stale directory entry';end if;
  return result;
 end if;
 result:=mushiverse_online_pilot.online_pilot_lobby_v1(p_action,p_card,p_code);
 if p_action='capabilities' and result->>'available'='true' and mushiverse_online_pilot.directory_enabled() then result:=result||'{"publicRooms":true}'::jsonb;end if;
 return result;
end$$;
revoke all on function public.online_pilot_lobby_v1(text,integer,text) from public,anon,authenticated,service_role;
commit;
