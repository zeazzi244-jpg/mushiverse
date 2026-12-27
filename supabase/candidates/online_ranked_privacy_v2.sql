-- Online V2 ranking privacy + pending ledger display, candidate only, after ranked combat.
begin;
create table mushiverse_ranked_v2.visibility(
 user_id uuid primary key references auth.users(id) on delete cascade,
 share_world boolean not null default false,share_domestic boolean not null default false,
 updated_at timestamptz not null default clock_timestamp());
alter table mushiverse_ranked_v2.visibility enable row level security;
revoke all on mushiverse_ranked_v2.visibility from public,anon,authenticated,service_role;
-- Explicit, independent yes/no choices; no country/name/location/email argument.
create function public.ranked_visibility_v2(p_action text,p_share_world boolean default null,p_share_domestic boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();v mushiverse_ranked_v2.visibility%rowtype;has_country boolean;rotate_alias boolean;
begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_action is null or p_action not in('state','set') or
 (p_action='state' and(p_share_world is not null or p_share_domestic is not null)) or
 (p_action='set' and(p_share_world is null or p_share_domestic is null)) then return '{"ok":false,"reason":"INVALID"}';end if;
 perform pg_advisory_xact_lock(726061,1);
 has_country:=exists(select 1 from mushiverse_ranked_v2.verified_country where user_id=u);
 select * into v from mushiverse_ranked_v2.visibility where user_id=u;
 if p_action='set' then
 if p_share_domestic and not has_country then return '{"ok":false,"reason":"COUNTRY_UNAVAILABLE"}';end if;
 rotate_alias:=(coalesce(v.share_world,false) and not p_share_world) or(coalesce(v.share_domestic,false) and not p_share_domestic);
 insert into mushiverse_ranked_v2.visibility(user_id,share_world,share_domestic) values(u,p_share_world,p_share_domestic)
 on conflict(user_id) do update set share_world=excluded.share_world,share_domestic=excluded.share_domestic,updated_at=clock_timestamp()
 returning * into v;
 -- Withdrawal never deletes rating/history. Rotate current opaque alias to break public cross-scope correlation.
 if rotate_alias then update mushiverse_ranked_v2.season_ratings set public_alias=gen_random_uuid()
 where season=mushiverse_ranked_v2.season_of(clock_timestamp()) and user_id=u;end if;
 end if;
 return jsonb_build_object('ok',true,'shareWorld',coalesce(v.share_world,false),'shareDomestic',coalesce(v.share_domestic,false),
 'verifiedCountryAvailable',has_country);
end $$;
create function mushiverse_ranked_v2.day_of(t timestamptz) returns date
 language sql immutable security invoker set search_path='' as $$select (t at time zone 'Asia/Tokyo')::date$$;
create or replace function mushiverse_ranked_v2.accept_terminal(p_match uuid,p_winner uuid,p_reason text,p_hp_a int,p_hp_b int)
 returns jsonb language plpgsql security invoker set search_path='' as $$
 declare m mushiverse_ranked_v2.matches%rowtype; d date;t timestamptz;
 lo_uid uuid;hi_uid uuid;ap int;ra int;rb int;da int:=0;rated boolean:=false;
 begin
 perform pg_advisory_xact_lock(726061,1);t:=clock_timestamp();d:=mushiverse_ranked_v2.day_of(t);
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


create or replace function public.ranked_read_v2(p_scope text,p_limit int default 30) returns jsonb
 language plpgsql security definer set search_path=public,pg_temp as $$
 declare u uuid:=auth.uid();s date:=mushiverse_ranked_v2.season_of(clock_timestamp()); c text;rows jsonb;own jsonb;
 begin
 if u is null or not mushiverse_friends.eligible(u) then return '{"ok":false,"reason":"AUTH_REQUIRED"}';end if;
 if not exists(select 1 from mushiverse_ranked_v2.config where id=1 and enabled) then return '{"ok":false,"reason":"UNAVAILABLE"}';end if;
 if p_scope is null or p_scope not in('world','domestic','history','season_rewards') or p_limit is null or p_limit<1 or p_limit>100 then return '{"ok":false,"reason":"INVALID"}';end if;
 if p_scope='season_rewards' then
 select coalesce(jsonb_agg(z.payload order by z.season desc),'[]'::jsonb) into rows from(
 select sr.season,jsonb_build_object('season',sr.season,'rankTier',sr.rank_tier,'frameCode',sr.frame_code,'bonusFreeCoins',sr.bonus_free_coins,'status','pending') payload
 from mushiverse_ranked_v2.season_reward_ledger sr where sr.user_id=u order by sr.season desc limit p_limit) z;
 return jsonb_build_object('ok',true,'rewards',rows);
 end if;
 if p_scope='history' then
 select coalesce(jsonb_agg(z.payload order by z.finished_at desc),'[]'::jsonb) into rows from(
 select x.finished_at,jsonb_build_object('matchId',x.match_id,'season',x.season,'opponent','anonymous',
 'win',x.winner=u,'rated',x.rated,'delta',case when x.a=u then x.delta_a else x.delta_b end,
 'reason',x.finish_reason,'finishedAt',x.finished_at) payload
 from mushiverse_ranked_v2.ranked_results x
 where x.a=u or x.b=u order by x.finished_at desc,x.match_id limit p_limit) z;
 return jsonb_build_object('ok',true,'history',rows);
 end if;
 if p_scope='domestic' then
 select country_code into c from mushiverse_ranked_v2.verified_country where user_id=u;
 if c is null then return '{"ok":false,"reason":"COUNTRY_UNAVAILABLE"}';end if;end if;
 with eligible as(
 select r.user_id,r.public_alias,r.rating,r.rated_played,rank() over(order by r.rating desc) placement
 from mushiverse_ranked_v2.season_ratings r join mushiverse_ranked_v2.visibility v on v.user_id=r.user_id
 where r.season=s and r.rated_played>0 and mushiverse_friends.eligible(r.user_id)
 and ((p_scope='world' and v.share_world) or (p_scope='domestic' and v.share_domestic and r.country_code=c
 and exists(select 1 from mushiverse_ranked_v2.verified_country vc where vc.user_id=r.user_id and vc.country_code=c)))),
 visible as(select * from eligible e where not exists(select 1 from mushiverse_friends.blocks b where(b.blocker=u and b.blocked=e.user_id) or(b.blocker=e.user_id and b.blocked=u))),
 limited as(select * from visible order by placement,public_alias limit p_limit)
 select (select coalesce(jsonb_agg(jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played)
 order by placement,public_alias),'[]'::jsonb) from limited),
 (select jsonb_build_object('rank',placement,'alias',public_alias,'rating',rating,'ratedPlayed',rated_played,'published',true) from eligible where user_id=u)
 into rows,own;
 if own is null then select jsonb_build_object('rank',null,'alias',null,'rating',r.rating,'ratedPlayed',r.rated_played,'published',false)
 into own from mushiverse_ranked_v2.season_ratings r where r.season=s and r.user_id=u;end if;
 return jsonb_build_object('ok',true,'season',s,'rows',rows,'own',own);
 end $$;

revoke all on function mushiverse_ranked_v2.day_of(timestamptz),mushiverse_ranked_v2.accept_terminal(uuid,uuid,text,int,int) from public,anon,authenticated,service_role;
revoke all on function public.ranked_visibility_v2(text,boolean,boolean),public.ranked_read_v2(text,int) from public,anon,authenticated,service_role;
grant execute on function public.ranked_visibility_v2(text,boolean,boolean),public.ranked_read_v2(text,int) to authenticated;
commit;
