\set ON_ERROR_STOP on
-- DISPOSABLE PG FIXTURE ONLY. Not a production activation script.
-- Synthetic users; no external credentials, production IDs, secrets or migrations.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='2min';
DO $preflight$
BEGIN
 IF current_database()<>'fixture' OR current_user<>'fixture' THEN RAISE EXCEPTION 'FIXTURE ONLY'; END IF;
 IF NOT EXISTS (SELECT 1 FROM mushiverse_online_pilot.config WHERE id=1 AND NOT enabled AND expires_at IS NULL)
 OR EXISTS (SELECT 1 FROM mushiverse_online_pilot.allowlist)
 OR EXISTS (SELECT 1 FROM mushiverse_online_pilot.budget)
 OR EXISTS (SELECT 1 FROM mushiverse_online_v2.battle_rooms)
 OR NOT EXISTS (SELECT 1 FROM mushiverse_online_v2.battle_system_config WHERE id=1 AND NOT private_enabled AND NOT combat_enabled AND NOT passphrase_enabled)
 OR mushiverse_social_v2.enabled() OR mushiverse_social_v2.referral_payout_enabled()
 OR EXISTS (SELECT 1 FROM mushiverse_ranked_v2.config WHERE enabled OR combat_enabled)
 THEN RAISE EXCEPTION 'expected fresh OFF foundation'; END IF;
 IF fixture_audit.protected_fingerprints() IS DISTINCT FROM (SELECT fingerprints FROM fixture_audit.snapshot)
 THEN RAISE EXCEPTION 'protected fixture mismatch before exercise'; END IF;
 -- Same lock used by pilot consume and underlying combat/lobby.
 PERFORM pg_advisory_xact_lock(726061,1);
END $preflight$;
GRANT EXECUTE ON FUNCTION public.online_pilot_lobby_v1(text,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb) TO service_role;
DO $exercise$
DECLARE a uuid:='00000000-0000-4000-8000-000000000005';
 b uuid:='00000000-0000-4000-8000-000000000006';
 outsider uuid:='00000000-0000-4000-8000-000000000003';
 r jsonb; mid uuid; code text; snapshot jsonb;
BEGIN
 IF NOT mushiverse_friends.eligible(a) OR NOT mushiverse_friends.eligible(b) THEN RAISE EXCEPTION 'fixture actors not eligible'; END IF;
 INSERT INTO mushiverse_online_pilot.allowlist(slot,uid,expires_at,active)
 VALUES (1,a,now()+interval '30 minutes',true),(2,b,now()+interval '30 minutes',true);
 UPDATE mushiverse_online_pilot.config SET expires_at=now()+interval '30 minutes' WHERE id=1;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 IF public.online_pilot_lobby_v1('capabilities')->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'grant alone activates pilot'; END IF;
 UPDATE mushiverse_online_v2.battle_system_config SET private_enabled=true,combat_enabled=true,passphrase_enabled=true WHERE id=1;
 UPDATE mushiverse_online_pilot.config SET enabled=true WHERE id=1;
 IF (SELECT count(*) FROM mushiverse_online_pilot.allowlist WHERE active)<>2 OR NOT mushiverse_online_pilot.pair_allowed(a,b) OR mushiverse_online_pilot.admitted(outsider)
 OR mushiverse_online_pilot.pair_allowed(a,a) OR mushiverse_online_pilot.pair_allowed(a,outsider)
 THEN RAISE EXCEPTION 'not exactly two scoped actors'; END IF;
 IF public.online_pilot_lobby_v1('capabilities')->>'available' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'owner capabilities denied'; END IF;
 r:=public.online_pilot_lobby_v1('create',1);
 IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'owner create denied';END IF;
 mid:=(r->'room'->>'id')::uuid;code:=r->'room'->>'code';
 IF mid IS NULL OR code IS NULL THEN RAISE EXCEPTION 'room missing'; END IF;
 PERFORM set_config('request.jwt.claim.sub',outsider::text,true);
 IF public.online_pilot_lobby_v1('join',3,code)->>'ok' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'outsider joins'; END IF;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 r:=public.online_pilot_lobby_v1('join',2,code);
 IF r->>'ok' IS DISTINCT FROM 'true' OR (r->'room'->>'id')::uuid IS DISTINCT FROM mid THEN RAISE EXCEPTION 'approved peer cannot join'; END IF;
 IF (SELECT count(*) FROM mushiverse_online_v2.battle_active_players WHERE room_id=mid)<>2 THEN RAISE EXCEPTION 'not two participants';END IF;
 r:=public.online_pilot_combat_v1(a,'status',mid);
 IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'approved combat status denied'; END IF;
 -- Initialize a synthetic trusted game only in the disposable fixture so shutdown is tested mid-match.
 r:=public.online_pilot_combat_v1(a,'initialize',mid,null,null,null,
   (SELECT revision FROM mushiverse_online_v2.battle_rooms WHERE id=mid),
   (SELECT jsonb_build_object('turn',0,'player',jsonb_build_array(jsonb_build_object('rarity',a_card->>'rarity','hp',96)),
      'cpu',jsonb_build_array(jsonb_build_object('rarity',b_card->>'rarity','hp',96)),'history','[]'::jsonb)
    FROM mushiverse_online_v2.battle_rooms WHERE id=mid));
 IF r->>'ok' IS DISTINCT FROM 'true' OR (SELECT status FROM mushiverse_online_v2.battle_rooms WHERE id=mid) IS DISTINCT FROM 'playing'
 THEN RAISE EXCEPTION 'fixture combat initialization failed'; END IF;
 -- Global expiry must fail closed even while RPC grants remain.
 UPDATE mushiverse_online_pilot.config SET expires_at=now()-interval '1 second' WHERE id=1;
 IF public.online_pilot_lobby_v1('state')->>'ok' IS DISTINCT FROM 'false'
 OR public.online_pilot_combat_v1(a,'heartbeat',mid)->>'ok' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'global expiry bypass'; END IF;
 UPDATE mushiverse_online_pilot.config SET expires_at=now()+interval '30 minutes' WHERE id=1;
 -- Peer revocation denies BOTH participants on an existing room.
 UPDATE mushiverse_online_pilot.allowlist SET active=false WHERE uid=b;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 IF public.online_pilot_lobby_v1('state')->>'ok' IS DISTINCT FROM 'false'
 OR public.online_pilot_combat_v1(a,'heartbeat',mid)->>'ok' IS DISTINCT FROM 'false'
 OR public.online_pilot_combat_v1(b,'heartbeat',mid)->>'ok' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'revocation bypass'; END IF;
 UPDATE mushiverse_online_pilot.allowlist SET active=true WHERE uid=b;
 -- Snapshot existing room; disabling a pilot must preserve the room/history, not fabricate KO or grant rewards.
 SELECT to_jsonb(m) INTO snapshot FROM mushiverse_online_v2.battle_rooms m WHERE id=mid;
 UPDATE mushiverse_online_pilot.config SET enabled=false,expires_at=now() WHERE id=1;
 UPDATE mushiverse_online_v2.battle_system_config SET private_enabled=false,combat_enabled=false,passphrase_enabled=false WHERE id=1;
 UPDATE mushiverse_online_pilot.allowlist SET active=false;
 IF public.online_pilot_lobby_v1('state')->>'ok' IS DISTINCT FROM 'false'
 OR public.online_pilot_lobby_v1('create',1)->>'ok' IS DISTINCT FROM 'false'
 OR public.online_pilot_combat_v1(a,'hand',mid,1,'rock',false)->>'ok' IS DISTINCT FROM 'false'
 OR public.online_pilot_combat_v1(b,'heartbeat',mid)->>'ok' IS DISTINCT FROM 'false'
 OR (SELECT to_jsonb(m) FROM mushiverse_online_v2.battle_rooms m WHERE id=mid) IS DISTINCT FROM snapshot
 OR EXISTS(SELECT 1 FROM mushiverse_online_v2.battle_round_picks)
 OR EXISTS(SELECT 1 FROM mushiverse_online_v2.battle_round_results)
 THEN RAISE EXCEPTION 'emergency stop changed existing room or accepted action'; END IF;
END $exercise$;
REVOKE ALL ON FUNCTION public.online_pilot_lobby_v1(text,integer,text),public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
DO $post$
DECLARE caller text;
BEGIN
 FOREACH caller IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
 IF has_function_privilege(caller,'public.online_pilot_lobby_v1(text,integer,text)','EXECUTE')
 OR has_function_privilege(caller,'public.online_pilot_combat_v1(uuid,text,uuid,integer,text,boolean,integer,jsonb)','EXECUTE')
 OR has_function_privilege(caller,'public.battle_private_lobby_v2(text,integer,text)','EXECUTE')
 OR has_function_privilege(caller,'public.battle_private_combat_v2(uuid,text,uuid,integer,text,boolean,integer,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'caller grant retained'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM mushiverse_online_pilot.config WHERE enabled)
 OR EXISTS(SELECT 1 FROM mushiverse_online_pilot.allowlist WHERE active)
 OR EXISTS(SELECT 1 FROM mushiverse_online_v2.battle_system_config WHERE private_enabled OR combat_enabled OR passphrase_enabled OR ranked_enabled)
 OR EXISTS(SELECT 1 FROM mushiverse_ranked_v2.config WHERE enabled OR combat_enabled)
 OR mushiverse_social_v2.enabled() OR mushiverse_social_v2.referral_payout_enabled()
 OR fixture_audit.protected_fingerprints() IS DISTINCT FROM (SELECT fingerprints FROM fixture_audit.snapshot)
 THEN RAISE EXCEPTION 'stop did not return to closed state or protected fixture changed'; END IF;
END $post$;
ROLLBACK;
DO $rolledback$
BEGIN
 IF EXISTS(SELECT 1 FROM mushiverse_online_pilot.allowlist) OR EXISTS(SELECT 1 FROM mushiverse_online_pilot.budget)
 OR EXISTS(SELECT 1 FROM mushiverse_online_v2.battle_rooms)
 OR fixture_audit.protected_fingerprints() IS DISTINCT FROM (SELECT fingerprints FROM fixture_audit.snapshot)
 THEN RAISE EXCEPTION 'fixture rollback failed'; END IF;
END $rolledback$;
SELECT 'PASS: two approved actors only; grant-alone blocked; outsider denied; global expiry and peer revocation fail closed; emergency stop before ACL revocation; no result/asset mutation; fixture rollback';
