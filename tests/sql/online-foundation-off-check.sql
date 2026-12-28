\set ON_ERROR_STOP on
-- DISPOSABLE DATABASE ONLY; runs before any fixture-only caller grants.
do $verify$
declare r record; caller text; rows bigint; a uuid:='00000000-0000-4000-8000-000000000005'; b uuid:='00000000-0000-4000-8000-000000000006';
begin
 if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;
 if fixture_audit.protected_fingerprints() is distinct from (select fingerprints from fixture_audit.snapshot) then raise exception 'protected fixture rows changed';end if;
 if not mushiverse_friends.eligible(a) then raise exception 'positive fixture actor missing';end if;
 if exists(select 1 from mushiverse_online_v2.battle_system_config where private_enabled or ranked_enabled or combat_enabled or passphrase_enabled)
 or exists(select 1 from mushiverse_ranked_v2.config where enabled or combat_enabled)
 or mushiverse_social_v2.enabled() or mushiverse_social_v2.referral_payout_enabled()
 then raise exception 'rollout not OFF';end if;
 for r in select n.nspname,c.relname,c.oid,c.relrowsecurity from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname=any(array['mushiverse_friends','mushiverse_friend_duel','mushiverse_online_v2','mushiverse_ranked_v2','mushiverse_social_v2']) and c.relkind='r'
 loop
  if not r.relrowsecurity then raise exception 'missing RLS';end if;
  foreach caller in array array['anon','authenticated','service_role'] loop
   if has_table_privilege(caller,r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'table access leaked: %/%',caller,r.relname;end if;
  end loop;
  execute format('select count(*) from %I.%I',r.nspname,r.relname) into rows;
  if r.relname in('battle_system_config','config','passphrase_pepper') then
   if rows<>1 then raise exception 'gate/key singleton count invalid';end if;
  elsif rows<>0 then raise exception 'unexpected user data seed: %/%',r.nspname,r.relname;end if;
 end loop;
 for r in select p.oid,p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
  and p.proname=any(array['mutual_friends_v1','friend_duel_v1','battle_private_lobby_v2','battle_private_combat_v2','battle_ranked_combat_v2','ranked_lobby_v2','ranked_read_v2','ranked_rematch_v2','ranked_visibility_v2','get_social_overview','search_user_by_friend_code','send_friend_request','respond_friend_request','remove_friend','block_user','unblock_user','update_presence_visibility','invite_friend_to_battle','respond_battle_invite','request_friend_rematch','submit_invite_code','qualify_invite_reward']) loop
  foreach caller in array array['anon','authenticated','service_role'] loop
   if has_function_privilege(caller,r.oid,'EXECUTE') then raise exception 'RPC caller leaked: %/%',caller,r.proname;end if;
  end loop;
 end loop;
 if to_regclass('public.pvp_matches') is not null or to_regclass('public.pvp_rounds') is not null then raise exception 'legacy PVP installed';end if;
 if (mushiverse_friend_duel.owned(a,1)->>'copies')::integer is distinct from 2 or (mushiverse_friend_duel.owned(a,1)->>'rarity') is distinct from 'R'
 or (mushiverse_friend_duel.owned(b,2)->>'copies')::integer is distinct from 1 or mushiverse_friend_duel.owned(b,1) is not null or mushiverse_friend_duel.owned(a,2) is not null
 then raise exception 'server ownership provenance mismatch';end if;
end $verify$;
begin;
-- Synthetic negative/positive proof exercise, rolled back before browser fixtures.
insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values
 ('negative-fixture','00000000-0000-4000-8000-000000000005',4,200,'[{"card_id":101,"rarity":"LR"},{"card_id":201,"rarity":"N"},{"card_id":"2","rarity":"SSR"},{"card_id":2,"rarity":"FORGED"}]'),
 ('malformed-fixture','00000000-0000-4000-8000-000000000005',1,50,'{"card_id":2,"rarity":"SSR"}');
insert into mushiverse_onboarding.partners(owner,card_id,stage) values
 ('00000000-0000-4000-8000-000000000003','mv-classic-003','completed');
do $ownership$
declare a uuid:='00000000-0000-4000-8000-000000000005'; c uuid:='00000000-0000-4000-8000-000000000003';
begin
 if mushiverse_friend_duel.owned(a,101) is not null or mushiverse_friend_duel.owned(a,201) is not null
 or mushiverse_friend_duel.owned(a,2) is not null or (mushiverse_friend_duel.owned(a,1)->>'copies')::int is distinct from 2
 or (mushiverse_friend_duel.owned(c,3)->>'card_id')::int is distinct from 3 or (mushiverse_friend_duel.owned(c,3)->>'rarity') is distinct from 'N'
 then raise exception 'unsafe ownership acceptance, malformed receipt intake or starter proof';end if;
end $ownership$;
rollback;
do $$begin
 if fixture_audit.protected_fingerprints() is distinct from (select fingerprints from fixture_audit.snapshot) then raise exception 'protected fixture changed after rollback';end if;
end$$;
select 'PASS: production-shaped OFF bundle; all RPC roles revoked; all RLS; no legacy mode; 10 protected fixture fingerprints unchanged; proof classic only, forged/LR/local-only denied';
