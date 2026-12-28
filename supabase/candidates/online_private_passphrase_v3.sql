-- Isolated V3 custom room passphrases. Apply after phase2; never auto-run in production.
-- No asset, combat, rating, friend or invite data changes. Both original gates and the new gate default OFF.
begin;
alter table mushiverse_online_v2.battle_system_config
 add column passphrase_enabled boolean not null default false;
alter table mushiverse_online_v2.battle_rooms
 add column passphrase_key bytea check(passphrase_key is null or octet_length(passphrase_key)=32);
create unique index online_waiting_passphrase on mushiverse_online_v2.battle_rooms(passphrase_key)
 where status='waiting' and passphrase_key is not null;

-- A per-installation, non-exposed random 244-bit secret. No raw passphrase
-- or client digest is stored. Client sends a fixed-length, domain-separated
-- SHA-256 token; server suffix-peppers it to prohibit offline guesses without secret.
-- A token is a credential; never expose it to another user or persist in localStorage.
create table mushiverse_online_v2.passphrase_pepper(
 id int primary key check(id=1), secret bytea not null check(octet_length(secret)=32));
alter table mushiverse_online_v2.passphrase_pepper enable row level security;
revoke all on mushiverse_online_v2.passphrase_pepper from public,anon,authenticated,service_role;
insert into mushiverse_online_v2.passphrase_pepper values(1,
 pg_catalog.decode(replace(pg_catalog.gen_random_uuid()::text,'-','')||replace(pg_catalog.gen_random_uuid()::text,'-',''),'hex'));
create function mushiverse_online_v2.passphrase_key(p_token text) returns bytea
language sql stable security invoker set search_path='' as $$
 select pg_catalog.sha256(pg_catalog.decode(substr(p_token,4),'hex')||secret)
 from mushiverse_online_v2.passphrase_pepper
 where id=1 and p_token ~ '^v3:[0-9a-f]{64}$'
$$;
revoke all on function mushiverse_online_v2.passphrase_key(text) from public,anon,authenticated,service_role;

-- Use the existing view (including later social extension), but never expose
-- the hidden random legacy code or passphrase lookup key of a custom room.
create function mushiverse_online_v2.passphrase_lobby_view(r mushiverse_online_v2.battle_rooms,u uuid,t timestamptz) returns jsonb
language sql stable security invoker set search_path='' as $$
 select case when r.passphrase_key is null then v
 else jsonb_set(jsonb_set(v,'{room,code}','null'::jsonb),'{room,customPassphrase}','true'::jsonb)
 end from (select mushiverse_online_v2.view_room(r,u,t) v) s
$$;
revoke all on function mushiverse_online_v2.passphrase_lobby_view(mushiverse_online_v2.battle_rooms,uuid,timestamptz) from public,anon,authenticated,service_role;
create or replace function public.battle_private_lobby_v2(p_action text,p_card int default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t timestamptz; r mushiverse_online_v2.battle_rooms%rowtype;
 config mushiverse_online_v2.battle_system_config%rowtype; c jsonb; code text; i int; lookup_key bytea;
 fails int; until_time timestamptz; unavailable constant jsonb:='{"ok":false,"reason":"ROOM_UNAVAILABLE"}';
begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}'; end if;
 if p_action is null or p_action not in('create','join','state','cancel','capabilities','cards') then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_catalog.pg_advisory_xact_lock(726061,1);
 t:=pg_catalog.clock_timestamp();
 select * into config from mushiverse_online_v2.battle_system_config where id=1;
 if not found or not config.private_enabled then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_action in('capabilities','cards') then
  if p_card is not null or p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  if p_action='capabilities' then return jsonb_build_object('ok',true,'available',config.combat_enabled,'customPassphrase',config.passphrase_enabled,'serverNow',t);end if;
  if not config.combat_enabled then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
  return jsonb_build_object('ok',true,'serverNow',t,'cards',coalesce((select jsonb_agg(s order by (s->>'card_id')::integer) from
   (select jsonb_build_object('card_id',(item->>'card_id')::integer,'copies',least(count(*),100),
      'rarity',(array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]) s
    from mushiverse_friend_duel.owned_receipt_items(u) item
    where item->>'card_id' in (select generate_series(1,100)::text) and jsonb_typeof(item->'card_id')='number' and item->>'rarity' in ('N','R','SR','SSR')
    group by item->>'card_id') cards),'[]'::jsonb));
 end if;
 perform mushiverse_online_v2.sweep(t);
 if p_action in('state','cancel') then
  if p_card is not null or p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  select m.* into r from mushiverse_online_v2.battle_active_players p
    join mushiverse_online_v2.battle_rooms m on m.id=p.room_id where p.user_id=u;
  if not found then return jsonb_build_object('ok',true,'room',null,'serverNow',t);end if;
  if p_action='cancel' then
   update mushiverse_online_v2.battle_rooms set status='cancelled' where id=r.id returning * into r;
   delete from mushiverse_online_v2.battle_active_players where room_id=r.id;
  end if;
  return mushiverse_online_v2.passphrase_lobby_view(r,u,t);
 end if;
 if p_action='create' then
  if p_code is not null then
   if not config.passphrase_enabled or p_code !~ '^v3:[0-9a-f]{64}$' then return '{"ok":false,"reason":"INVALID"}';end if;
   -- Creation is also an existence probe: share the authenticated admission
   -- budget with joins, including repeated duplicate custom-phrase creation.
   delete from mushiverse_online_v2.room_join_attempts where uid=u and at<=t-interval '1 hour';
   select cooldown_until into until_time from mushiverse_online_v2.room_join_cooldowns where uid=u;
   if until_time>t then return unavailable;end if;
   if (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 minute')>=5
    or (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 hour')>=20 then return unavailable;end if;
   insert into mushiverse_online_v2.room_join_attempts(uid,at) values(u,t);
   if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
   lookup_key:=mushiverse_online_v2.passphrase_key(p_code);
   if lookup_key is null then return unavailable;end if;
   if exists(select 1 from mushiverse_online_v2.battle_rooms m where m.status='waiting' and m.passphrase_key=lookup_key) then return unavailable;end if;
  end if;
  if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
  c:=mushiverse_friend_duel.owned(u,p_card);
  if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
  if (select count(*) from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing'))>= config.max_active_matches then
   return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  for i in 1..10 loop
   code:=mushiverse_online_v2.room_code();
   begin
    insert into mushiverse_online_v2.battle_rooms(code,a,a_card,expires_at,passphrase_key)
     values(code,u,c,t+interval '15 minutes',lookup_key) returning * into r;
    exit;
   exception when unique_violation then null;
   end;
  end loop;
  if r.id is null then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
  return mushiverse_online_v2.passphrase_lobby_view(r,u,t);
 end if;
 -- Count invalid-format/nonexistent/full/expired attempts too, never reveal room reason.
 delete from mushiverse_online_v2.room_join_attempts where uid=u and at<=t-interval '1 hour';
 select cooldown_until into until_time from mushiverse_online_v2.room_join_cooldowns where uid=u;
 if until_time>t then return unavailable;end if;
 if until_time is not null then
  update mushiverse_online_v2.room_join_cooldowns set cooldown_until=null,consecutive=0 where uid=u;
 end if;
 if (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 minute')>=5
 or (select count(*) from mushiverse_online_v2.room_join_attempts where uid=u and at>t-interval '1 hour')>=20 then return unavailable;end if;
 insert into mushiverse_online_v2.room_join_attempts(uid,at) values(u,t);
 if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
 c:=mushiverse_friend_duel.owned(u,p_card);
 if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
 if config.passphrase_enabled and p_code ~ '^v3:[0-9a-f]{64}$' then lookup_key:=mushiverse_online_v2.passphrase_key(p_code);end if;
 select * into r from mushiverse_online_v2.battle_rooms m
  where ((m.passphrase_key is null and m.code=p_code and p_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$')
     or (lookup_key is not null and m.passphrase_key=lookup_key))
  and m.status='waiting' and m.expires_at>t and m.b is null and m.a<>u
  and mushiverse_friends.eligible(m.a)
  and not exists(select 1 from mushiverse_friends.blocks b where (b.blocker=u and b.blocked=m.a) or(b.blocker=m.a and b.blocked=u))
  for update;
 if not found or mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int) is null then
  insert into mushiverse_online_v2.room_join_cooldowns(uid,consecutive) values(u,1)
  on conflict(uid) do update set consecutive=mushiverse_online_v2.room_join_cooldowns.consecutive+1
  returning consecutive into fails;
  if fails>=5 then update mushiverse_online_v2.room_join_cooldowns set cooldown_until=t+interval '5 minutes' where uid=u;end if;
  return unavailable;
 end if;
 -- No active friend/legacy row can be inserted while room reservation exists:
 -- trigger shares the admission lock. Snapshot owner again at the actual join.
 update mushiverse_online_v2.battle_rooms set b=u,b_card=c,a_card=mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int),status='ready'
  where id=r.id returning * into r;
 insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
 update mushiverse_online_v2.room_join_attempts set failed=false where uid=u and at=t;
 delete from mushiverse_online_v2.room_join_cooldowns where uid=u;
 return mushiverse_online_v2.passphrase_lobby_view(r,u,t);
end$$;

revoke all on function public.battle_private_lobby_v2(text,int,text) from public,anon,authenticated,service_role;
grant execute on function public.battle_private_lobby_v2(text,int,text) to authenticated;
commit;
