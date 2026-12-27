-- Rank-only read admission contract for isolated UI, after ranked combat.
begin;
-- Extra storage defense: a ranked combat room can never enter private wait-code search.
alter table mushiverse_online_v2.battle_rooms add constraint ranked_never_wait_code check(mode='private' or status<>'waiting');
create or replace function public.ranked_lobby_v2(p_action text,p_card int default null) returns jsonb
 language plpgsql security definer set search_path=public,pg_temp as $$
 declare u uuid:=auth.uid();t timestamptz;s date;cfg mushiverse_online_v2.battle_system_config%rowtype;
 r mushiverse_ranked_v2.reservations%rowtype;c jsonb;available boolean;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if p_action is null or p_action not in('enqueue','state','cancel','capabilities','cards') or(p_action<>'enqueue' and p_card is not null) then return '{"ok":false,"reason":"INVALID"}';end if;
 if p_action in('capabilities','cards') then
  t:=pg_catalog.clock_timestamp();
  available:=exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled and combat_enabled);
  if p_action='capabilities' then return jsonb_build_object('ok',true,'available',available,'serverNow',t);end if;
  if not available then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
  return jsonb_build_object('ok',true,'serverNow',t,'cards',coalesce((select jsonb_agg(cards.proof order by (cards.proof->>'card_id')::integer) from
   (select jsonb_build_object('card_id',(item->>'card_id')::integer,'copies',least(count(*),100),
    'rarity',(array_agg(item->>'rarity' order by array_position(array['N','R','SR','SSR'],item->>'rarity') desc))[1]) proof
    from (select results from public.gacha_earned_draws where user_id=u union all select results from public.gacha_paid_draws where user_id=u) receipts
    cross join lateral jsonb_array_elements(receipts.results) item
    where item->>'card_id' in (select generate_series(1,100)::text) and jsonb_typeof(item->'card_id')='number' and item->>'rarity' in ('N','R','SR','SSR')
    group by item->>'card_id') cards),'[]'::jsonb));
 end if;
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


revoke all on function public.ranked_lobby_v2(text,int) from public,anon,authenticated,service_role;
grant execute on function public.ranked_lobby_v2(text,int) to authenticated;
commit;
