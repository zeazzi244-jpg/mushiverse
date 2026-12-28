\set ON_ERROR_STOP on
-- Disposable fixture only. Never apply to production.
do $$begin
 if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;
 if exists(select 1 from mushiverse_online_pilot.allowlist) or exists(select 1 from mushiverse_online_pilot.config where enabled) or
 has_function_privilege('authenticated','public.online_pilot_lobby_v1(text,integer,text)','EXECUTE') or
 has_function_privilege('service_role','public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb)','EXECUTE') then raise exception 'default pilot not closed';end if;
end$$;
grant execute on function public.online_pilot_lobby_v1(text,integer,text) to authenticated;
grant execute on function public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb) to service_role;
insert into mushiverse_online_pilot.allowlist(slot,uid,expires_at,active) values
 (1,'00000000-0000-4000-8000-000000000005',now()+interval '1 hour',true),
 (2,'00000000-0000-4000-8000-000000000006',now()+interval '1 hour',true);
update mushiverse_online_pilot.config set expires_at=now()+interval '1 hour';
begin;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000005';b uuid:='00000000-0000-4000-8000-000000000006';outsider uuid:='00000000-0000-4000-8000-000000000003';r jsonb;
begin
 if has_function_privilege('authenticated','public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb)','EXECUTE')
 or has_function_privilege('anon','public.online_pilot_lobby_v1(text,integer,text)','EXECUTE')
 or has_function_privilege('authenticated','public.battle_private_lobby_v2(text,integer,text)','EXECUTE')
 or has_function_privilege('service_role','public.battle_private_combat_v2(uuid,text,uuid,integer,text,boolean,integer,jsonb)','EXECUTE')
 or has_table_privilege('authenticated','mushiverse_online_pilot.allowlist','SELECT') then raise exception 'bad pilot ACL';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if public.online_pilot_lobby_v1('capabilities')->>'ok'='true' then raise exception 'pilot off opened';end if;
 update mushiverse_online_pilot.config set enabled=true;
 update mushiverse_online_v2.battle_system_config set private_enabled=true,combat_enabled=true;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 if public.online_pilot_lobby_v1('capabilities')->>'ok'='true' or mushiverse_online_pilot.admitted(outsider) then raise exception 'metadata only outsider admitted';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if public.online_pilot_lobby_v1('capabilities')->>'pilot'<>'true' or public.online_pilot_lobby_v1('cards')->'cards'->0->>'card_id'<>'1' then raise exception 'owner card proof';end if;
 if public.online_pilot_lobby_v1('create',201)->>'ok'='true' or public.online_pilot_lobby_v1('create',101)->>'ok'='true' or public.online_pilot_lobby_v1('create',2)->>'ok'='true' then raise exception 'unverified card';end if;
 r:=public.online_pilot_lobby_v1('create',1);
 if r->>'ok'<>'true' then raise exception 'pilot create %',r;end if;
 if public.online_pilot_lobby_v1('join',1,r->'room'->>'code')->>'ok'='true' then raise exception 'self match';end if;
 insert into mushiverse_online_pilot.allowlist(slot,uid,expires_at,active) values(3,outsider,now()+interval '1 hour',true);
 if mushiverse_online_pilot.pair_allowed(b,outsider) or mushiverse_online_pilot.pair_allowed(a,a) then raise exception 'non-owner or self pair';end if;
 update mushiverse_online_pilot.allowlist set active=false where uid=b;
 if mushiverse_online_pilot.pair_allowed(a,b) then raise exception 'revoked peer admitted';end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.online_pilot_lobby_v1('join',2,r->'room'->>'code')->>'ok'='true' then raise exception 'revoked peer join';end if;
 update mushiverse_online_pilot.allowlist set active=true where uid=b;
 if not mushiverse_online_pilot.pair_allowed(a,b) then raise exception 'owner peer pair';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 update mushiverse_online_pilot.budget set minute_calls=180 where uid=a;
 if public.online_pilot_lobby_v1('state')->>'ok'='true' then raise exception 'budget bypass';end if;
 update mushiverse_online_pilot.allowlist set expires_at=now()-interval '1 sec' where uid=a;
 if mushiverse_online_pilot.admitted(a) then raise exception 'expired owner admitted';end if;
end$$;
rollback;
select 'PASS: independent allowlist, default OFF, old RPCs denied, owner pairing, self/outsider/revoked/expired denied, card proof, rate limit';
