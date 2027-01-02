-- V2 phase 1: isolated candidate ONLY (never auto-run migrations).
-- Private code lobby and reserved two verified cards. No combat/rewards/production.
begin;
create schema mushiverse_online_v2;
revoke all on schema mushiverse_online_v2 from public,anon,authenticated,service_role;
create table mushiverse_online_v2.battle_system_config(
 id int primary key check(id=1), private_enabled boolean not null default false,
 ranked_enabled boolean not null default false check(not ranked_enabled),
 combat_enabled boolean not null default false,
 max_active_matches int not null default 80 check(max_active_matches between 1 and 100),
 max_queue_size int not null default 200 check(max_queue_size between 1 and 200));
insert into mushiverse_online_v2.battle_system_config(id) values(1);
create table mushiverse_online_v2.battle_rooms(
 id uuid primary key default gen_random_uuid(),
 code text not null check(code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'),
 a uuid not null references auth.users(id) on delete cascade,
 b uuid references auth.users(id) on delete cascade,
 a_card jsonb not null, b_card jsonb,
 status text not null default 'waiting' check(status in('waiting','ready','playing','finished','expired','cancelled')),
 expires_at timestamptz not null, created_at timestamptz not null default clock_timestamp(),
 check(a<>b), check((status not in('ready','playing','finished')) or (b is not null and b_card is not null)));
create unique index online_waiting_code on mushiverse_online_v2.battle_rooms(code) where status='waiting';
create index online_expiry on mushiverse_online_v2.battle_rooms(expires_at) where status in('waiting','ready','playing');
create table mushiverse_online_v2.battle_active_players(
 user_id uuid primary key references auth.users(id) on delete cascade,
 room_id uuid not null references mushiverse_online_v2.battle_rooms(id) on delete cascade,
 state text not null default 'waiting' check(state in('waiting','queued','playing')));
create index online_active_room on mushiverse_online_v2.battle_active_players(room_id);
create table mushiverse_online_v2.room_join_attempts(
 uid uuid not null references auth.users(id) on delete cascade,
 at timestamptz not null default clock_timestamp(), failed boolean not null default true);
create index online_attempts_uid_at on mushiverse_online_v2.room_join_attempts(uid,at desc);
create table mushiverse_online_v2.room_join_cooldowns(
 uid uuid primary key references auth.users(id) on delete cascade,
 consecutive int not null default 0 check(consecutive>=0), cooldown_until timestamptz);
-- No picks/results publication before combat is implemented. Even owner has no table grants.
alter table mushiverse_online_v2.battle_system_config enable row level security;
alter table mushiverse_online_v2.battle_rooms enable row level security;
alter table mushiverse_online_v2.battle_active_players enable row level security;
alter table mushiverse_online_v2.room_join_attempts enable row level security;
alter table mushiverse_online_v2.room_join_cooldowns enable row level security;
revoke all on all tables in schema mushiverse_online_v2 from public,anon,authenticated,service_role;

-- CSPRNG UUID first six bytes (avoids fixed UUID version/variant bits);
-- each uniformly random byte maps without modulo bias into the 32-char alphabet.
create function mushiverse_online_v2.room_code() returns text
language plpgsql volatile security invoker set search_path='' as $$
declare bytes bytea:=decode(substr(replace(gen_random_uuid()::text,'-',''),1,12),'hex');
 alpha constant text:='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; result text:=''; i int;
begin
 for i in 0..5 loop result:=result||substr(alpha,1+get_byte(bytes,i)%32,1);end loop;
 return result;
end$$;
create function mushiverse_online_v2.sweep(t timestamptz) returns void
language plpgsql security invoker set search_path='' as $$
begin
 update mushiverse_online_v2.battle_rooms set status='expired'
 where status in('waiting','ready','playing') and expires_at<=t;
 delete from mushiverse_online_v2.battle_active_players p using mushiverse_online_v2.battle_rooms r
 where p.room_id=r.id and r.status not in('waiting','ready','playing');
end$$;
create function mushiverse_online_v2.occupied(p uuid,t timestamptz) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from mushiverse_online_v2.battle_active_players x
  join mushiverse_online_v2.battle_rooms r on r.id=x.room_id
  where x.user_id=p and r.status in('waiting','ready','playing') and r.expires_at>t)
 or exists(select 1 from mushiverse_friend_duel.matches m where p in(m.a,m.b) and
  (m.phase='init' or (m.phase='invited' and m.deadline>t) or
   (m.phase='playing' and (m.deadline>t or (m.a_hand is not null and m.b_hand is not null)))))
 or exists(select 1 from public.pvp_matches m where p in(m.player_one,m.player_two)
  and m.status in('waiting','ready','playing') and m.expires_at>t)
$$;
-- Same lock as friend-duel v1. Both directions enforce occupancy. No friend data mutation.
create function mushiverse_online_v2.guard_friend() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(726061,1);
 if new.phase in('invited','init','playing') and exists(
  select 1 from mushiverse_online_v2.battle_active_players p
   join mushiverse_online_v2.battle_rooms r on r.id=p.room_id
  where p.user_id in(new.a,new.b) and r.status in('waiting','ready','playing') and r.expires_at>clock_timestamp())
 then raise exception 'ALREADY_IN_BATTLE'; end if;
 return new;
end$$;
create trigger online_guard_friend before insert or update of phase,a,b on mushiverse_friend_duel.matches
for each row execute function mushiverse_online_v2.guard_friend();
create function mushiverse_online_v2.guard_legacy() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(726061,1);
 if new.status in('waiting','ready','playing') and exists(
  select 1 from mushiverse_online_v2.battle_active_players p
   join mushiverse_online_v2.battle_rooms r on r.id=p.room_id
  where p.user_id in(new.player_one,new.player_two) and r.status in('waiting','ready','playing') and r.expires_at>clock_timestamp())
 then raise exception 'ALREADY_IN_BATTLE'; end if;
 return new;
end$$;
create trigger online_guard_legacy before insert or update of status,player_one,player_two on public.pvp_matches
for each row execute function mushiverse_online_v2.guard_legacy();
-- Legacy v1 lobby endpoints are NOT the official modes. Isolated candidate only:
-- retire admission, but leave historical rows and status/round inspection intact.
revoke execute on function public.pvp_join_random_v1(),public.pvp_join_friend_v1(text),public.pvp_create_friend_v1(text)
 from public,anon,authenticated;
create function mushiverse_online_v2.view_room(r mushiverse_online_v2.battle_rooms,u uuid,t timestamptz) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('ok',true,'room',jsonb_build_object('id',r.id,'status',r.status,
  'code',case when u=r.a and r.status='waiting' then r.code else null end,
  'mode','private','expiresAt',r.expires_at,'yourCard',case when u=r.a then r.a_card else r.b_card end,
  'opponentReady',r.b is not null),'serverNow',t)
 where u in(r.a,r.b)
$$;
-- Client RPC: input card is ID only, caller identity always derived from auth.uid().
-- Existing card ownership proof is read-only trusted earned/paid and first-partner receipts; fail closed
-- for any local-only/non-classic/LR card until authoritative all-400 ownership exists.
-- Resolve stable species IDs from issuer-written receipts for this owner only.
create function mushiverse_online_v2.private_roster(u uuid) returns table(card_id integer,copies integer,rarity text)
language sql stable security invoker set search_path='' as $$
 with catalogue(id,species) as (
  select n,'mv-classic-'||lpad(n::text,3,'0') from generate_series(1,100) n
  union all select n+100,'AI-'||lpad(n::text,3,'0') from generate_series(1,100) n
  union all values
    (201,'mv-original-moss-swallowtail'),
    (202,'mv-original-moss-moth'),
    (203,'mv-original-moss-stag'),
    (204,'mv-original-moss-rhinoceros'),
    (205,'mv-original-moss-jewel'),
    (206,'mv-original-moss-ladybird'),
    (207,'mv-original-moss-longhorn'),
    (208,'mv-original-moss-dragonfly'),
    (209,'mv-original-moss-mantis'),
    (210,'mv-original-moss-bee'),
    (211,'mv-original-moss-cicada'),
    (212,'mv-original-moss-grasshopper'),
    (213,'mv-original-moss-cricket'),
    (214,'mv-original-moss-firefly'),
    (215,'mv-original-moss-pondskater'),
    (216,'mv-original-dew-swallowtail'),
    (217,'mv-original-dew-moth'),
    (218,'mv-original-dew-stag'),
    (219,'mv-original-dew-rhinoceros'),
    (220,'mv-original-dew-jewel'),
    (221,'mv-original-dew-ladybird'),
    (222,'mv-original-dew-longhorn'),
    (223,'mv-original-dew-dragonfly'),
    (224,'mv-original-dew-mantis'),
    (225,'mv-original-dew-bee'),
    (226,'mv-original-dew-cicada'),
    (227,'mv-original-dew-grasshopper'),
    (228,'mv-original-dew-cricket'),
    (229,'mv-original-dew-firefly'),
    (230,'mv-original-dew-pondskater'),
    (231,'mv-original-ember-swallowtail'),
    (232,'mv-original-ember-moth'),
    (233,'mv-original-ember-stag'),
    (234,'mv-original-ember-rhinoceros'),
    (235,'mv-original-ember-jewel'),
    (236,'mv-original-ember-ladybird'),
    (237,'mv-original-ember-longhorn'),
    (238,'mv-original-ember-dragonfly'),
    (239,'mv-original-ember-mantis'),
    (240,'mv-original-ember-bee'),
    (241,'mv-original-ember-cicada'),
    (242,'mv-original-ember-grasshopper'),
    (243,'mv-original-ember-cricket'),
    (244,'mv-original-ember-firefly'),
    (245,'mv-original-ember-pondskater'),
    (246,'mv-original-frost-swallowtail'),
    (247,'mv-original-frost-moth'),
    (248,'mv-original-frost-stag'),
    (249,'mv-original-frost-rhinoceros'),
    (250,'mv-original-frost-jewel'),
    (251,'mv-original-frost-ladybird'),
    (252,'mv-original-frost-longhorn'),
    (253,'mv-original-frost-dragonfly'),
    (254,'mv-original-frost-mantis'),
    (255,'mv-original-frost-bee'),
    (256,'mv-original-frost-cicada'),
    (257,'mv-original-frost-grasshopper'),
    (258,'mv-original-frost-cricket'),
    (259,'mv-original-frost-firefly'),
    (260,'mv-original-frost-pondskater'),
    (261,'mv-original-berry-swallowtail'),
    (262,'mv-original-berry-moth'),
    (263,'mv-original-berry-stag'),
    (264,'mv-original-berry-rhinoceros'),
    (265,'mv-original-berry-jewel'),
    (266,'mv-original-berry-ladybird'),
    (267,'mv-original-berry-longhorn'),
    (268,'mv-original-berry-dragonfly'),
    (269,'mv-original-berry-mantis'),
    (270,'mv-original-berry-bee'),
    (271,'mv-original-berry-cicada'),
    (272,'mv-original-berry-grasshopper'),
    (273,'mv-original-berry-cricket'),
    (274,'mv-original-berry-firefly'),
    (275,'mv-original-berry-pondskater'),
    (276,'mv-original-tide-swallowtail'),
    (277,'mv-original-tide-moth'),
    (278,'mv-original-tide-stag'),
    (279,'mv-original-tide-rhinoceros'),
    (280,'mv-original-tide-jewel'),
    (281,'mv-original-tide-ladybird'),
    (282,'mv-original-tide-longhorn'),
    (283,'mv-original-tide-dragonfly'),
    (284,'mv-original-tide-mantis'),
    (285,'mv-original-tide-bee'),
    (286,'mv-original-tide-cicada'),
    (287,'mv-original-tide-grasshopper'),
    (288,'mv-original-tide-cricket'),
    (289,'mv-original-tide-firefly'),
    (290,'mv-original-tide-pondskater'),
    (291,'mv-original-fern-swallowtail'),
    (292,'mv-original-fern-moth'),
    (293,'mv-original-fern-stag'),
    (294,'mv-original-fern-rhinoceros'),
    (295,'mv-original-fern-jewel'),
    (296,'mv-original-fern-ladybird'),
    (297,'mv-original-fern-longhorn'),
    (298,'mv-original-fern-dragonfly'),
    (299,'mv-original-fern-mantis'),
    (300,'mv-original-fern-bee'),
    (301,'mv-original-fern-cicada'),
    (302,'mv-original-fern-grasshopper'),
    (303,'mv-original-fern-cricket'),
    (304,'mv-original-fern-firefly'),
    (305,'mv-original-fern-pondskater'),
    (306,'mv-original-honey-swallowtail'),
    (307,'mv-original-honey-moth'),
    (308,'mv-original-honey-stag'),
    (309,'mv-original-honey-rhinoceros'),
    (310,'mv-original-honey-jewel'),
    (311,'mv-original-honey-ladybird'),
    (312,'mv-original-honey-longhorn'),
    (313,'mv-original-honey-dragonfly'),
    (314,'mv-original-honey-mantis'),
    (315,'mv-original-honey-bee'),
    (316,'mv-original-honey-cicada'),
    (317,'mv-original-honey-grasshopper'),
    (318,'mv-original-honey-cricket'),
    (319,'mv-original-honey-firefly'),
    (320,'mv-original-honey-pondskater'),
    (321,'mv-original-mist-swallowtail'),
    (322,'mv-original-mist-moth'),
    (323,'mv-original-mist-stag'),
    (324,'mv-original-mist-rhinoceros'),
    (325,'mv-original-mist-jewel'),
    (326,'mv-original-mist-ladybird'),
    (327,'mv-original-mist-longhorn'),
    (328,'mv-original-mist-dragonfly'),
    (329,'mv-original-mist-mantis'),
    (330,'mv-original-mist-bee'),
    (331,'mv-original-mist-cicada'),
    (332,'mv-original-mist-grasshopper'),
    (333,'mv-original-mist-cricket'),
    (334,'mv-original-mist-firefly'),
    (335,'mv-original-mist-pondskater'),
    (336,'mv-original-amethyst-swallowtail'),
    (337,'mv-original-amethyst-moth'),
    (338,'mv-original-amethyst-stag'),
    (339,'mv-original-amethyst-rhinoceros'),
    (340,'mv-original-amethyst-jewel'),
    (341,'mv-original-amethyst-ladybird'),
    (342,'mv-original-amethyst-longhorn'),
    (343,'mv-original-amethyst-dragonfly'),
    (344,'mv-original-amethyst-mantis'),
    (345,'mv-original-amethyst-bee'),
    (346,'mv-original-amethyst-cicada'),
    (347,'mv-original-amethyst-grasshopper'),
    (348,'mv-original-amethyst-cricket'),
    (349,'mv-original-amethyst-firefly'),
    (350,'mv-original-amethyst-pondskater'),
    (351,'mv-original-auspice-swallowtail'),
    (352,'mv-original-auspice-moth'),
    (353,'mv-original-auspice-stag'),
    (354,'mv-original-auspice-rhinoceros'),
    (355,'mv-original-auspice-jewel'),
    (356,'mv-original-auspice-ladybird'),
    (357,'mv-original-auspice-longhorn'),
    (358,'mv-original-auspice-dragonfly'),
    (359,'mv-original-auspice-mantis'),
    (360,'mv-original-auspice-bee'),
    (361,'mv-original-auspice-cicada'),
    (362,'mv-original-auspice-grasshopper'),
    (363,'mv-original-auspice-cricket'),
    (364,'mv-original-auspice-firefly'),
    (365,'mv-original-auspice-pondskater'),
    (366,'mv-original-dusk-swallowtail'),
    (367,'mv-original-dusk-moth'),
    (368,'mv-original-dusk-stag'),
    (369,'mv-original-dusk-rhinoceros'),
    (370,'mv-original-dusk-jewel'),
    (371,'mv-original-dusk-ladybird'),
    (372,'mv-original-dusk-longhorn'),
    (373,'mv-original-dusk-dragonfly'),
    (374,'mv-original-dusk-mantis'),
    (375,'mv-original-dusk-bee'),
    (376,'mv-original-dusk-cicada'),
    (377,'mv-original-dusk-grasshopper'),
    (378,'mv-original-dusk-cricket'),
    (379,'mv-original-dusk-firefly'),
    (380,'mv-original-dusk-pondskater'),
    (381,'mv-original-lichen-swallowtail'),
    (382,'mv-original-lichen-moth'),
    (383,'mv-original-lichen-stag'),
    (384,'mv-original-lichen-rhinoceros'),
    (385,'mv-original-lichen-jewel'),
    (386,'mv-original-lichen-ladybird'),
    (387,'mv-original-lichen-longhorn'),
    (388,'mv-original-lichen-dragonfly'),
    (389,'mv-original-lichen-mantis'),
    (390,'mv-original-lichen-bee'),
    (391,'mv-original-lichen-cicada'),
    (392,'mv-original-lichen-grasshopper'),
    (393,'mv-original-lichen-cricket'),
    (394,'mv-original-lichen-firefly'),
    (395,'mv-original-lichen-pondskater'),
    (396,'mv-original-moonblade-stag'),
    (397,'mv-original-celestial-moon-moth'),
    (398,'mv-original-sunlight-empress-bee'),
    (399,'mv-original-emerald-blade-mantis'),
    (400,'mv-original-prism-star-jewel')
 )
 select c.id,least(count(*),100)::integer,
 (array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]
 from mushiverse_friend_duel.owned_receipt_items(u) item
 join catalogue c on item->'card_id'=to_jsonb(c.id) or item->'card_id'=to_jsonb(c.species)
 where item->>'rarity' in ('N','R','SR','SSR')
 group by c.id
$$;
revoke all on function mushiverse_online_v2.private_roster(uuid) from public,anon,authenticated,service_role;

create function public.battle_private_lobby_v2(p_action text,p_card int default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); t timestamptz; r mushiverse_online_v2.battle_rooms%rowtype;
 config mushiverse_online_v2.battle_system_config%rowtype; c jsonb; code text; i int;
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
  if p_action='capabilities' then return jsonb_build_object('ok',true,'available',config.combat_enabled,'serverNow',t);end if;
  if not config.combat_enabled then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
  return jsonb_build_object('ok',true,'serverNow',t,'cards',coalesce((select jsonb_agg(to_jsonb(card) order by card.card_id) from mushiverse_online_v2.private_roster(u) card),'[]'::jsonb));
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
  return mushiverse_online_v2.view_room(r,u,t);
 end if;
 if p_action='create' then
  if p_code is not null then return '{"ok":false,"reason":"INVALID"}';end if;
  if mushiverse_online_v2.occupied(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
  c:=(select to_jsonb(card) from mushiverse_online_v2.private_roster(u) card where card.card_id=p_card);
  if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
  if (select count(*) from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing'))>= config.max_active_matches then
   return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  for i in 1..10 loop
   code:=mushiverse_online_v2.room_code();
   begin
    insert into mushiverse_online_v2.battle_rooms(code,a,a_card,expires_at)
     values(code,u,c,t+interval '15 minutes') returning * into r;
    exit;
   exception when unique_violation then null;
   end;
  end loop;
  if r.id is null then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
  insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
  return mushiverse_online_v2.view_room(r,u,t);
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
 c:=(select to_jsonb(card) from mushiverse_online_v2.private_roster(u) card where card.card_id=p_card);
 if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
 select * into r from mushiverse_online_v2.battle_rooms m
  where m.code=p_code and p_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
  and m.status='waiting' and m.expires_at>t and m.b is null and m.a<>u
  and mushiverse_friends.eligible(m.a)
  and not exists(select 1 from mushiverse_friends.blocks b where (b.blocker=u and b.blocked=m.a) or(b.blocker=m.a and b.blocked=u))
  for update;
 if not found or (select to_jsonb(card) from mushiverse_online_v2.private_roster(r.a) card where card.card_id=(r.a_card->>'card_id')::int) is null then
  insert into mushiverse_online_v2.room_join_cooldowns(uid,consecutive) values(u,1)
  on conflict(uid) do update set consecutive=mushiverse_online_v2.room_join_cooldowns.consecutive+1
  returning consecutive into fails;
  if fails>=5 then update mushiverse_online_v2.room_join_cooldowns set cooldown_until=t+interval '5 minutes' where uid=u;end if;
  return unavailable;
 end if;
 -- No active friend/legacy row can be inserted while room reservation exists:
 -- trigger shares the admission lock. Snapshot owner again at the actual join.
 update mushiverse_online_v2.battle_rooms set b=u,b_card=c,a_card=(select to_jsonb(card) from mushiverse_online_v2.private_roster(r.a) card where card.card_id=(r.a_card->>'card_id')::int),status='ready'
  where id=r.id returning * into r;
 insert into mushiverse_online_v2.battle_active_players(user_id,room_id) values(u,r.id);
 update mushiverse_online_v2.room_join_attempts set failed=false where uid=u and at=t;
 delete from mushiverse_online_v2.room_join_cooldowns where uid=u;
 return mushiverse_online_v2.view_room(r,u,t);
end$$;
revoke all on all functions in schema mushiverse_online_v2 from public,anon,authenticated,service_role;
revoke all on function public.battle_private_lobby_v2(text,int,text) from public,anon,authenticated,service_role;
grant execute on function public.battle_private_lobby_v2(text,int,text) to authenticated;
commit;
