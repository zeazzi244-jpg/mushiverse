\set ON_ERROR_STOP on
-- Run only against disposable fixture after OFF candidate and fixture activation grants.
begin;
do $test$
declare a uuid:='00000000-0000-4000-8000-000000000005'; b uuid:='00000000-0000-4000-8000-000000000006'; outsider uuid:='00000000-0000-4000-8000-000000000003';r jsonb; mid uuid; code text; deadline timestamptz;
begin
 if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;
 if not (select relrowsecurity from pg_class where oid='mushiverse_online_pilot.ready_checks'::regclass) or has_table_privilege('authenticated','mushiverse_online_pilot.ready_checks','SELECT') or has_table_privilege('service_role','mushiverse_online_pilot.ready_checks','UPDATE') then raise exception 'ready table exposed';end if;
 update mushiverse_online_pilot.config set enabled=true;update mushiverse_online_v2.battle_system_config set private_enabled=true,combat_enabled=true;
 perform set_config('request.jwt.claim.sub',a::text,true);r:=public.online_pilot_lobby_v1('create',1);code:=r->'room'->>'code';mid:=(r->'room'->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',b::text,true);r:=public.online_pilot_lobby_v1('join',2,code);
 if r->>'ok' is distinct from 'true' then raise exception 'join failed';end if;
 r:=public.online_pilot_combat_v1(a,'initialize',mid,null,null,null,0,'{}');
 if r->'match'->>'status' is distinct from 'ready' or r->'ready_check'->>'a_ready' is distinct from 'false' then raise exception 'old/early initialize not blocked';end if;
 r:=public.online_pilot_combat_v1(outsider,'ready',mid);
 if r->>'ok' is distinct from 'false' then raise exception 'outsider admitted';end if;
 r:=public.online_pilot_combat_v1(a,'ready',mid,0);
 if r->>'reason' is distinct from 'invalid' then raise exception 'invalid ready payload accepted';end if;
 r:=public.online_pilot_combat_v1(a,'ready',mid);
 if r->'ready_check'->>'a_ready' is distinct from 'true' or r->'ready_check'->>'b_ready' is distinct from 'false' or r->'ready_check'->>'starts_at' is not null then raise exception 'one player started early';end if;
 r:=public.online_pilot_combat_v1(a,'ready',mid);
 if r->'ready_check'->>'starts_at' is not null then raise exception 'duplicate ready started early';end if;
 r:=public.online_pilot_combat_v1(b,'ready',mid);deadline:=(r->'ready_check'->>'starts_at')::timestamptz;
 if deadline is null or deadline <=clock_timestamp()+interval '2 seconds' or r->'match'->>'status' is distinct from 'ready' then raise exception 'countdown missing';end if;
 r:=public.online_pilot_combat_v1(a,'initialize',mid,null,null,null,0,'{}');
 if r->'match'->>'status' is distinct from 'ready' or (r->'ready_check'->>'starts_at')::timestamptz is distinct from deadline then raise exception 'early countdown initialize';end if;
 r:=public.online_pilot_combat_v1(b,'ready',mid);
 if (r->'ready_check'->>'starts_at')::timestamptz is distinct from deadline then raise exception 'retry extended countdown';end if;
 if exists(select 1 from mushiverse_online_v2.battle_round_picks where match_id=mid) or exists(select 1 from mushiverse_online_v2.battle_rooms where id=mid and (game is not null or round_deadline is not null)) then raise exception 'round opened early';end if;
end $test$;
rollback;
select 'PASS: mutual ready, outsider/early/duplicate rejection, server countdown, no early picks/round timer';
