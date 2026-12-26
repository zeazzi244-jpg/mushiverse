-- Online V2 ranked foundation, isolated candidate ONLY. Not a migration/deployment.
-- Apply after private phase1 (and re-audit after private combat phase2). No asset writes.
begin;
create schema mushiverse_ranked_v2;
revoke all on schema mushiverse_ranked_v2 from public,anon,authenticated,service_role;
-- Separate isolated gate: phase1's production-style ranked gate remains hard OFF.
create table mushiverse_ranked_v2.config(
 id int primary key check(id=1), enabled boolean not null default false);
insert into mushiverse_ranked_v2.config(id) values(1);
create table mushiverse_ranked_v2.verified_country(
 user_id uuid primary key references auth.users(id) on delete cascade,
 country_code text not null check(country_code ~ '^[A-Z]{2}$'));
create table mushiverse_ranked_v2.season_ratings(
 season date not null check(season= date_trunc('month',season::timestamp)::date),
 user_id uuid not null references auth.users(id) on delete cascade,
 public_alias uuid not null default gen_random_uuid(),
 country_code text check(country_code is null or country_code ~ '^[A-Z]{2}$'),
 rating int not null default 1000 check(rating between 0 and 1000000),
 rated_played int not null default 0 check(rated_played>=0),
 total_played int not null default 0 check(total_played>=rated_played),
 primary key(season,user_id), unique(season,public_alias));
create index ranked_world on mushiverse_ranked_v2.season_ratings(season,rating desc,public_alias) where rated_played>0;
create index ranked_domestic on mushiverse_ranked_v2.season_ratings(season,country_code,rating desc,public_alias) where rated_played>0;
create table mushiverse_ranked_v2.matches(
 id uuid primary key default gen_random_uuid(),
 season date not null check(season=date_trunc('month',season::timestamp)::date),
 a uuid not null references auth.users(id), b uuid not null references auth.users(id),
 a_card jsonb not null,b_card jsonb not null,
 status text not null default 'reserved' check(status in('reserved','playing','finished','cancelled')),
 created_at timestamptz not null default clock_timestamp(), reservation_end timestamptz not null,
 started_at timestamptz, finished_at timestamptz,
 rating_applied boolean not null default false, check(a<>b),
 check((status not in('playing','finished')) or started_at is not null),
 check((status<>'finished') or (finished_at is not null and rating_applied)));
create table mushiverse_ranked_v2.reservations(
 user_id uuid primary key references auth.users(id) on delete cascade,
 season date not null, card jsonb not null,
 state text not null check(state in('queued','paired','playing')), 
 joined_at timestamptz not null, lease_until timestamptz,
 match_id uuid references mushiverse_ranked_v2.matches(id),
 foreign key(season,user_id) references mushiverse_ranked_v2.season_ratings(season,user_id),
 check((state='queued' and match_id is null and lease_until is not null)
  or (state='paired' and match_id is not null and lease_until is not null)
  or (state='playing' and match_id is not null and lease_until is null)));
create index ranked_queue on mushiverse_ranked_v2.reservations(season,joined_at) where state='queued';
create index ranked_reservation_match on mushiverse_ranked_v2.reservations(match_id);
create table mushiverse_ranked_v2.pair_daily(
 day_jst date not null, lo uuid not null references auth.users(id), hi uuid not null references auth.users(id),
 applied_count smallint not null check(applied_count between 1 and 3), check(lo<hi),
 primary key(day_jst,lo,hi));
-- Append-only outcome/rating ledger. No external insert/update privileges. No coins.
create table mushiverse_ranked_v2.ranked_results(
 match_id uuid primary key references mushiverse_ranked_v2.matches(id),
 season date not null,a uuid not null references auth.users(id),b uuid not null references auth.users(id),
 winner uuid not null references auth.users(id),finish_reason text not null check(finish_reason in('ko','disconnect')),
 hp_a int not null check(hp_a>=0),hp_b int not null check(hp_b>=0),
 finished_at timestamptz not null, day_jst date not null, rated boolean not null,
 delta_a int not null,delta_b int not null, check(a<>b),check(winner in(a,b)),check(delta_a+delta_b=0),
 check(rated or (delta_a=0 and delta_b=0)),
 check(finish_reason<>'ko' or ((winner=a and hp_a>0 and hp_b=0) or (winner=b and hp_b>0 and hp_a=0))));
create index ranked_results_a on mushiverse_ranked_v2.ranked_results(a,finished_at desc);
create index ranked_results_b on mushiverse_ranked_v2.ranked_results(b,finished_at desc);
-- Pending-only, unconnected to wallets; no public claim/grant or issuance in this phase.
create table mushiverse_ranked_v2.season_reward_ledger(
 season date not null,user_id uuid not null references auth.users(id),
 rank_tier text not null,frame_code text,bonus_free_coins int not null default 0 check(bonus_free_coins>=0),
 reward_status text not null default 'pending' check(reward_status='pending'),primary key(season,user_id));

alter table mushiverse_ranked_v2.config enable row level security;
alter table mushiverse_ranked_v2.verified_country enable row level security;
alter table mushiverse_ranked_v2.season_ratings enable row level security;
alter table mushiverse_ranked_v2.matches enable row level security;
alter table mushiverse_ranked_v2.reservations enable row level security;
alter table mushiverse_ranked_v2.pair_daily enable row level security;
alter table mushiverse_ranked_v2.ranked_results enable row level security;
alter table mushiverse_ranked_v2.season_reward_ledger enable row level security;
revoke all on all tables in schema mushiverse_ranked_v2 from public,anon,authenticated,service_role;
create function mushiverse_ranked_v2.season_of(t timestamptz) returns date
 language sql immutable security invoker set search_path='' as $$
 select date_trunc('month',t at time zone 'Asia/Tokyo')::date $$;
create function mushiverse_ranked_v2.reserved(p uuid,t timestamptz) returns boolean
 language sql stable security invoker set search_path='' as $$
 select exists(select 1 from mushiverse_ranked_v2.reservations r where r.user_id=p and
  (r.state='playing' or(r.lease_until>t and(r.state='paired' or r.season=mushiverse_ranked_v2.season_of(t))))) $$;
-- Shared lock across phase1 lobby and friend/legacy. Preserve the existing owned checks.
-- Rename existing occupied function by OID; replace name with a compatibility wrapper.
alter function mushiverse_online_v2.occupied(uuid,timestamptz) rename to occupied_nonranked;
create function mushiverse_online_v2.occupied(p uuid,t timestamptz) returns boolean
 language sql stable security invoker set search_path='' as $$
 select mushiverse_online_v2.occupied_nonranked(p,t) or mushiverse_ranked_v2.reserved(p,t) $$;
-- Hard exclusion guards also protect if future phase2 rewrites occupied().
create function mushiverse_ranked_v2.guard_online_active() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin perform pg_advisory_xact_lock(726061,1);
 if mushiverse_ranked_v2.reserved(new.user_id,clock_timestamp()) then raise exception 'ALREADY_IN_BATTLE';end if;return new;end $$;
create trigger ranked_guard_online before insert or update of user_id,room_id,state on mushiverse_online_v2.battle_active_players
 for each row execute function mushiverse_ranked_v2.guard_online_active();
create function mushiverse_ranked_v2.guard_friend() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin perform pg_advisory_xact_lock(726061,1);
 if new.phase in('invited','init','playing') and
 (mushiverse_ranked_v2.reserved(new.a,clock_timestamp()) or mushiverse_ranked_v2.reserved(new.b,clock_timestamp()))
 then raise exception 'ALREADY_IN_BATTLE';end if;return new;end $$;
create trigger ranked_guard_friend before insert or update of phase,a,b on mushiverse_friend_duel.matches
 for each row execute function mushiverse_ranked_v2.guard_friend();
create function mushiverse_ranked_v2.guard_legacy() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin perform pg_advisory_xact_lock(726061,1);
 if new.status in('waiting','ready','playing') and
 (mushiverse_ranked_v2.reserved(new.player_one,clock_timestamp()) or mushiverse_ranked_v2.reserved(new.player_two,clock_timestamp()))
 then raise exception 'ALREADY_IN_BATTLE';end if;return new;end $$;
create trigger ranked_guard_legacy before insert or update of status,player_one,player_two on public.pvp_matches
 for each row execute function mushiverse_ranked_v2.guard_legacy();

create function mushiverse_ranked_v2.sweep(t timestamptz) returns void
 language plpgsql security invoker set search_path='' as $$
 begin
 update mushiverse_ranked_v2.matches set status='cancelled' where status='reserved' and reservation_end<=t;
 delete from mushiverse_ranked_v2.reservations r where
 (r.state='queued' and(r.lease_until<=t or r.season<>mushiverse_ranked_v2.season_of(t) or not mushiverse_friends.eligible(r.user_id)))
 or(r.state='paired' and exists(select 1 from mushiverse_ranked_v2.matches m where m.id=r.match_id and m.status='cancelled'));
 end $$;
create function mushiverse_ranked_v2.active_count(t timestamptz) returns bigint
 language sql stable security invoker set search_path='' as $$
 select (select count(*) from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing') and (expires_at>t or status='playing'))
 +(select count(*) from mushiverse_friend_duel.matches m where m.phase='init' or(m.phase='invited' and m.deadline>t)
 or(m.phase='playing' and(m.deadline>t or(m.a_hand is not null and m.b_hand is not null))))
 +(select count(*) from public.pvp_matches where status in('waiting','ready','playing') and expires_at>t)
 +(select count(*) from mushiverse_ranked_v2.matches where status='playing' or(status='reserved' and reservation_end>t)) $$;
-- Combined admission count; no extra wait/match can slip in from private while rank is active.
create function mushiverse_ranked_v2.guard_room_capacity() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare cap int;
 begin
 perform pg_advisory_xact_lock(726061,1);
 if exists(select 1 from mushiverse_ranked_v2.matches m where m.status='playing' or (m.status='reserved' and m.reservation_end>clock_timestamp())) then
 select max_active_matches into cap from mushiverse_online_v2.battle_system_config where id=1;
 if cap is null or mushiverse_ranked_v2.active_count(clock_timestamp())>=cap then raise exception 'SERVICE_BUSY';end if;
 end if; return new; end $$;
create trigger ranked_guard_room_capacity before insert on mushiverse_online_v2.battle_rooms
 for each row execute function mushiverse_ranked_v2.guard_room_capacity();

-- Fair window: both players' waiting time determines the radius. 150 Elo initially,
-- +50 per 30s, max 300. Values are candidates, not final product balancing.
create function mushiverse_ranked_v2.radius(joined timestamptz,t timestamptz) returns int
 language sql immutable security invoker set search_path='' as $$
 select least(300,150+50*greatest(0,floor(extract(epoch from(t-joined))/30)::int)) $$;
create function mushiverse_ranked_v2.try_pair(u uuid,t timestamptz,cap int) returns void
 language plpgsql security invoker set search_path='' as $$
 declare r mushiverse_ranked_v2.reservations%rowtype;q mushiverse_ranked_v2.reservations%rowtype;
 own int; c jsonb; other_card jsonb; mid uuid;until_time timestamptz:=t+interval '30 seconds';
 begin
 select * into r from mushiverse_ranked_v2.reservations where user_id=u and state='queued';
 if not found or mushiverse_ranked_v2.active_count(t)>=cap then return;end if;
 c:=mushiverse_friend_duel.owned(u,(r.card->>'card_id')::int);
 if c is null or mushiverse_online_v2.occupied_nonranked(u,t) then
 delete from mushiverse_ranked_v2.reservations where user_id=u;return;end if;
 select rating into own from mushiverse_ranked_v2.season_ratings where season=r.season and user_id=u;
 -- Global lock makes this bounded scan atomic; queue <=200. Do not pair blocked accounts.
 for q in select p.* from mushiverse_ranked_v2.reservations p
 join mushiverse_ranked_v2.season_ratings sr on(sr.season=p.season and sr.user_id=p.user_id)
 where p.state='queued' and p.season=r.season and p.user_id<>u and p.lease_until>t
 and abs(sr.rating-own)<=least(mushiverse_ranked_v2.radius(r.joined_at,t),mushiverse_ranked_v2.radius(p.joined_at,t))
 and not exists(select 1 from mushiverse_friends.blocks b where(b.blocker=u and b.blocked=p.user_id) or(b.blocker=p.user_id and b.blocked=u))
 order by abs(sr.rating-own),p.joined_at,p.user_id limit 200
 loop
 if not mushiverse_friends.eligible(q.user_id) or mushiverse_online_v2.occupied_nonranked(q.user_id,t) then continue;end if;
 other_card:=mushiverse_friend_duel.owned(q.user_id,(q.card->>'card_id')::int);
 if other_card is null then delete from mushiverse_ranked_v2.reservations where user_id=q.user_id;continue;end if;
 insert into mushiverse_ranked_v2.matches(season,a,b,a_card,b_card,reservation_end)
 values(r.season,u,q.user_id,c,other_card,until_time) returning id into mid;
 update mushiverse_ranked_v2.reservations set state='paired',match_id=mid,lease_until=until_time,
 card=case when user_id=u then c else other_card end where user_id in(u,q.user_id);
 return;
 end loop;
 end $$;

-- Public API only derives caller and card ID. This is a reservation, NOT a playable battle.
create function public.ranked_lobby_v2(p_action text,p_card int default null) returns jsonb
 language plpgsql security definer set search_path=public,pg_temp as $$
 declare u uuid:=auth.uid();t timestamptz;s date;cfg mushiverse_online_v2.battle_system_config%rowtype;
 r mushiverse_ranked_v2.reservations%rowtype;c jsonb;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if p_action is null or p_action not in('enqueue','state','cancel') or(p_action<>'enqueue' and p_card is not null) then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_catalog.pg_advisory_xact_lock(726061,1);t:=pg_catalog.clock_timestamp();s:=mushiverse_ranked_v2.season_of(t);
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 select * into cfg from mushiverse_online_v2.battle_system_config where id=1;
 if not found then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 perform mushiverse_ranked_v2.sweep(t);
 select * into r from mushiverse_ranked_v2.reservations where user_id=u;
 if p_action='cancel' then
 if not found then return jsonb_build_object('ok',true,'state',null);end if;
 if r.state='playing' then return '{"ok":false,"reason":"MATCH_ALREADY_STARTED"}';end if;
 if r.state='queued' then delete from mushiverse_ranked_v2.reservations where user_id=u;
 else update mushiverse_ranked_v2.matches set status='cancelled' where id=r.match_id and status='reserved';
 delete from mushiverse_ranked_v2.reservations where match_id=r.match_id;end if;
 return jsonb_build_object('ok',true,'state',null);
 end if;
 if p_action='enqueue' then
 if found or mushiverse_online_v2.occupied_nonranked(u,t) then return '{"ok":false,"reason":"ALREADY_IN_BATTLE"}';end if;
 c:=mushiverse_friend_duel.owned(u,p_card);
 if c is null then return '{"ok":false,"reason":"CARD_NOT_OWNED"}';end if;
 if mushiverse_ranked_v2.active_count(t)>=cfg.max_active_matches or
 (select count(*) from mushiverse_ranked_v2.reservations where state='queued')>=cfg.max_queue_size then return '{"ok":false,"reason":"SERVICE_BUSY"}';end if;
 insert into mushiverse_ranked_v2.season_ratings(season,user_id,country_code) values(s,u,
 (select country_code from mushiverse_ranked_v2.verified_country where user_id=u)) on conflict(season,user_id) do nothing;
 insert into mushiverse_ranked_v2.reservations(user_id,season,card,state,joined_at,lease_until)
 values(u,s,c,'queued',t,t+interval '2 minutes');
 end if;
 perform mushiverse_ranked_v2.try_pair(u,t,cfg.max_active_matches);
 select * into r from mushiverse_ranked_v2.reservations where user_id=u;
 if not found then return jsonb_build_object('ok',true,'state',null,'serverNow',t);end if;
 return jsonb_build_object('ok',true,'state',r.state,'season',r.season,'matchId',r.match_id,'expiresAt',r.lease_until,
 'yourCard',r.card,'serverNow',t,'rating',(select rating from mushiverse_ranked_v2.season_ratings where season=r.season and user_id=u));
 end $$;

-- FUTURE trusted combat bridge only: internal owner function, no public/service RPC/grants.
-- Engine must prove its authoritative terminal result after exact reserved participants/card
-- identity; this stage contains no client-driven finish or start adapter.
create function mushiverse_ranked_v2.accept_terminal(p_match uuid,p_winner uuid,p_reason text,p_hp_a int,p_hp_b int)
 returns jsonb language plpgsql security invoker set search_path='' as $$
 declare m mushiverse_ranked_v2.matches%rowtype; d date;t timestamptz;
 lo_uid uuid;hi_uid uuid;ap int;ra int;rb int;da int:=0;rated boolean:=false;
 begin
 perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();d:=(t at time zone 'Asia/Tokyo')::date;
 select * into m from mushiverse_ranked_v2.matches where id=p_match for update;
 if not found then return '{"ok":false,"reason":"MATCH_UNAVAILABLE"}';end if;
 if m.status='finished' and m.rating_applied then
 return jsonb_build_object('ok',true,'replayed',true,'rated',(select rr.rated from mushiverse_ranked_v2.ranked_results rr where rr.match_id=p_match));end if;
 if m.status<>'playing' or m.rating_applied or m.started_at is null or m.started_at>t or
 p_winner is null or p_winner not in(m.a,m.b) or p_reason is null or p_reason not in('ko','disconnect') or
 p_hp_a is null or p_hp_b is null or least(p_hp_a,p_hp_b)<0 or
 (p_reason='disconnect' and least(p_hp_a,p_hp_b)=0) or
 (p_reason='ko' and not((p_winner=m.a and p_hp_a>0 and p_hp_b=0)or(p_winner=m.b and p_hp_b>0 and p_hp_a=0)))
 then return '{"ok":false,"reason":"INVALID_TERMINAL"}';end if;
 if (select count(*) from mushiverse_ranked_v2.reservations where match_id=m.id and state='playing' and user_id in(m.a,m.b))<>2
 then return '{"ok":false,"reason":"INVALID_TERMINAL"}';end if;
 lo_uid:=least(m.a,m.b);hi_uid:=greatest(m.a,m.b);
 -- Count incident day (JST), canonical unordered pair, capped by CHECK+atomic update.
 insert into mushiverse_ranked_v2.pair_daily(day_jst,lo,hi,applied_count) values(d,lo_uid,hi_uid,1)
 on conflict(day_jst,lo,hi) do update set applied_count=mushiverse_ranked_v2.pair_daily.applied_count+1
 where mushiverse_ranked_v2.pair_daily.applied_count<3 returning applied_count into ap;
 if found then
 select rating into ra from mushiverse_ranked_v2.season_ratings where season=m.season and user_id=m.a for update;
 select rating into rb from mushiverse_ranked_v2.season_ratings where season=m.season and user_id=m.b for update;
 -- K32; symmetric integer delta keeps total rating unchanged. Clamp no negative rating.
 da:=round(32*(case when p_winner=m.a then 1::numeric else 0::numeric end
 -1/(1+power(10::numeric,greatest(-20::numeric,least(20::numeric,(rb-ra)::numeric/400))))))::int;
 da:=greatest(-ra,-(1000000-rb),least(rb,1000000-ra,da));rated:=true;
 end if;
 update mushiverse_ranked_v2.season_ratings set
 rating=rating+case when user_id=m.a then da else -da end,
 rated_played=rated_played+case when rated then 1 else 0 end,total_played=total_played+1
 where season=m.season and user_id in(m.a,m.b);
 insert into mushiverse_ranked_v2.ranked_results(match_id,season,a,b,winner,finish_reason,hp_a,hp_b,finished_at,day_jst,rated,delta_a,delta_b)
 values(p_match,m.season,m.a,m.b,p_winner,p_reason,p_hp_a,p_hp_b,t,d,rated,da,-da);
 update mushiverse_ranked_v2.matches set status='finished',finished_at=t,rating_applied=true where id=p_match;
 delete from mushiverse_ranked_v2.reservations where match_id=p_match;
 return jsonb_build_object('ok',true,'replayed',false,'rated',rated,'deltaA',da,'deltaB',-da);
 end $$;

-- Leaderboard uses opaque per-season aliases only. Country derives from operator-verified
-- source (not GPS, request country or user_metadata); absent domestic source fails closed.
create function public.ranked_read_v2(p_scope text,p_limit int default 30) returns jsonb
 language plpgsql security definer set search_path=public,pg_temp as $$
 declare u uuid:=auth.uid();s date:=mushiverse_ranked_v2.season_of(clock_timestamp()); c text;rows jsonb;own jsonb;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_scope is null or p_scope not in('world','domestic','history') or p_limit is null or p_limit<1 or p_limit>100 then return '{"ok":false,"reason":"INVALID"}';end if;
 if p_scope='history' then
 select coalesce(jsonb_agg(z.payload order by z.finished_at desc),'[]'::jsonb) into rows from(
 select x.finished_at,jsonb_build_object('matchId',x.match_id,'season',x.season,'opponent',o.public_alias,
 'win',x.winner=u,'rated',x.rated,'delta',case when x.a=u then x.delta_a else x.delta_b end,
 'reason',x.finish_reason,'finishedAt',x.finished_at) payload
 from mushiverse_ranked_v2.ranked_results x join mushiverse_ranked_v2.season_ratings o
 on(o.season=x.season and o.user_id=case when x.a=u then x.b else x.a end)
 where x.a=u or x.b=u order by x.finished_at desc,x.match_id limit p_limit) z;
 return jsonb_build_object('ok',true,'history',rows);
 end if;
 if p_scope='domestic' then
 select country_code into c from mushiverse_ranked_v2.verified_country where user_id=u;
 if c is null then return '{"ok":false,"reason":"COUNTRY_UNAVAILABLE"}';end if;end if;
 with eligible as(
 select user_id,public_alias,rating,rated_played,rank() over(order by rating desc) placement
 from mushiverse_ranked_v2.season_ratings r where r.season=s and r.rated_played>0
 and (p_scope='world' or r.country_code=c) and mushiverse_friends.eligible(r.user_id)),
 visible as(select * from eligible e where not exists(select 1 from mushiverse_friends.blocks b where(b.blocker=u and b.blocked=e.user_id) or(b.blocker=e.user_id and b.blocked=u))),
 limited as(select * from visible order by placement,public_alias limit p_limit)
 select (select coalesce(jsonb_agg(jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played)
 order by placement,public_alias),'[]'::jsonb) from limited),
 (select jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played) from eligible where user_id=u)
 into rows,own;
 return jsonb_build_object('ok',true,'season',s,'rows',rows,'own',own);
 end $$;
revoke all on all functions in schema mushiverse_ranked_v2 from public,anon,authenticated,service_role;
revoke all on function mushiverse_online_v2.occupied(uuid,timestamptz) from public,anon,authenticated,service_role;
revoke all on function public.ranked_lobby_v2(text,int),public.ranked_read_v2(text,int) from public,anon,authenticated,service_role;
grant execute on function public.ranked_lobby_v2(text,int),public.ranked_read_v2(text,int) to authenticated;
commit;
