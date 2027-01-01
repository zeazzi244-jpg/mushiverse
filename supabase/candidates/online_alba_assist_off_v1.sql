-- OFF candidate only, separate authorization required for any deployment.
begin;
do $$ begin
 if exists(select 1 from mushiverse_online_v2.battle_system_config where private_enabled or combat_enabled or ranked_enabled or passphrase_enabled)
 or exists(select 1 from mushiverse_ranked_v2.config where enabled or combat_enabled)
 or exists(select 1 from mushiverse_online_v2.battle_active_players)
 or exists(select 1 from mushiverse_ranked_v2.reservations)
 or exists(select 1 from mushiverse_online_v2.battle_rooms where status in('waiting','ready','playing'))
 then raise exception 'ALBA_ASSIST_OFF_PREFLIGHT';end if;
end $$;
create function mushiverse_online_v2.alba_assist_enabled() returns boolean language sql stable security invoker set search_path='' as 'select false';
create function mushiverse_online_v2.alba_assist_eligible(u uuid) returns boolean language plpgsql stable security invoker set search_path='' as $$
begin
 if u is null or not mushiverse_online_v2.alba_assist_enabled() then return false;end if;
 if pg_catalog.to_regclass('public.albaseraph_inventory') is null then return false;end if;
 if not exists(select 1 from public.gacha_earned_draws where user_id=u and results @> '[{"card_id":101,"rarity":"LR"}]'::jsonb union all select 1 from public.gacha_paid_draws where user_id=u and results @> '[{"card_id":101,"rarity":"LR"}]'::jsonb) then return false;end if;
 return exists(
 with receipts as (
 select user_id,results from public.gacha_earned_draws where results @> '[{"card_id":101,"rarity":"LR"}]'::jsonb
 union all select user_id,results from public.gacha_paid_draws where results @> '[{"card_id":101,"rarity":"LR"}]'::jsonb
 ), lr as (
 select r.user_id,item->'edition' edition
 from receipts r cross join lateral jsonb_array_elements(case when jsonb_typeof(r.results)='array' then r.results else '[]'::jsonb end) item
 where item->'card_id'='101'::jsonb and item->>'rarity'='LR' and item->'edition' in ('1'::jsonb,'2'::jsonb,'3'::jsonb)
 ), unique_serials as (select edition from lr group by edition having count(*)=1)
 select 1 from lr join unique_serials using(edition)
 join public.albaseraph_inventory inventory on inventory.singleton and inventory.issued between 1 and 3
 where lr.user_id=u and (lr.edition::text)::numeric<=inventory.issued);
end $$;
create function mushiverse_online_v2.selected_card(u uuid,requested int) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare proof jsonb;
begin
 if requested is null or requested=0 or requested not between -100 and 100 then return null;end if;
 if requested<0 and not mushiverse_online_v2.alba_assist_eligible(u) then return null;end if;
 proof:=mushiverse_friend_duel.owned(u,abs(requested));if proof is null then return null;end if;
 return case when requested<0 then proof||'{"alba_assist":true}'::jsonb else proof end;
end $$;
create function mushiverse_online_v2.revalidate_card(u uuid,snapshot jsonb) returns jsonb language sql stable security invoker set search_path='' as $$
 select mushiverse_online_v2.selected_card(u,case when snapshot->'alba_assist'='true'::jsonb then -(snapshot->>'card_id')::int else (snapshot->>'card_id')::int end)
$$;
revoke all on function mushiverse_online_v2.alba_assist_enabled(),mushiverse_online_v2.alba_assist_eligible(uuid),mushiverse_online_v2.selected_card(uuid,integer),mushiverse_online_v2.revalidate_card(uuid,jsonb) from public,anon,authenticated,service_role;
-- Exact source-match guards retain existing ACL and all unrelated logic.
do $patch$
declare def text; f text;
begin
 f:='public.battle_private_lobby_v2(text,integer,text)';def:=pg_get_functiondef(f::regprocedure);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(u,p_card)$old$,'')))/length($old$mushiverse_friend_duel.owned(u,p_card)$old$)<>2 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 1',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(u,p_card)$old$,$new$mushiverse_online_v2.selected_card(u,p_card)$new$);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int)$old$)<>2 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 2',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(r.a,r.a_card)$new$);
 if (length(def)-length(replace(def,$old$'serverNow',t,'cards',coalesce($old$,'')))/length($old$'serverNow',t,'cards',coalesce($old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 3',f;end if;
 def:=replace(def,$old$'serverNow',t,'cards',coalesce($old$,$new$'serverNow',t,'albaAssistEligible',mushiverse_online_v2.alba_assist_eligible(u),'cards',coalesce($new$);
 execute def;
 f:='public.ranked_lobby_v2(text,integer)';def:=pg_get_functiondef(f::regprocedure);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(u,p_card)$old$,'')))/length($old$mushiverse_friend_duel.owned(u,p_card)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 1',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(u,p_card)$old$,$new$mushiverse_online_v2.selected_card(u,p_card)$new$);
 if (length(def)-length(replace(def,$old$'serverNow',t,'cards',coalesce($old$,'')))/length($old$'serverNow',t,'cards',coalesce($old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 2',f;end if;
 def:=replace(def,$old$'serverNow',t,'cards',coalesce($old$,$new$'serverNow',t,'albaAssistEligible',mushiverse_online_v2.alba_assist_eligible(u),'cards',coalesce($new$);
 execute def;
 f:='mushiverse_ranked_v2.try_pair(uuid,timestamp with time zone,integer)';def:=pg_get_functiondef(f::regprocedure);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(u,(r.card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(u,(r.card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 1',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(u,(r.card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(u,r.card)$new$);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(q.user_id,(q.card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(q.user_id,(q.card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 2',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(q.user_id,(q.card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(q.user_id,q.card)$new$);
 execute def;
 f:='public.battle_ranked_combat_v2(uuid,text,uuid,integer,text,boolean,integer,jsonb)';def:=pg_get_functiondef(f::regprocedure);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 1',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(m.a,m.a_card)$new$);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 2',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(m.b,m.b_card)$new$);
 execute def;
 f:='mushiverse_online_v2.combat_core_v2(text,uuid,text,uuid,integer,text,boolean,integer,jsonb)';def:=pg_get_functiondef(f::regprocedure);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 1',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(m.a,(m.a_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(m.a,m.a_card)$new$);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 2',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(m.b,(m.b_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(m.b,m.b_card)$new$);
 if (length(def)-length(replace(def,$old$or p_game->'cpu'->0->>'rarity' is distinct from m.b_card->>'rarity'$old$,'')))/length($old$or p_game->'cpu'->0->>'rarity' is distinct from m.b_card->>'rarity'$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 3',f;end if;
 def:=replace(def,$old$or p_game->'cpu'->0->>'rarity' is distinct from m.b_card->>'rarity'$old$,$new$or p_game->'cpu'->0->>'rarity' is distinct from m.b_card->>'rarity'
     or coalesce(p_game->'player'->0->'albaAssist','false'::jsonb) is distinct from coalesce(m.a_card->'alba_assist','false'::jsonb)
     or coalesce(p_game->'cpu'->0->'albaAssist','false'::jsonb) is distinct from coalesce(m.b_card->'alba_assist','false'::jsonb)$new$);
 if (length(def)-length(replace(def,$old$evt:=p_game->'history'->(-1);$old$,'')))/length($old$evt:=p_game->'history'->(-1);$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 4',f;end if;
 def:=replace(def,$old$evt:=p_game->'history'->(-1);$old$,$new$if (m.a_card->'alba_assist'='true'::jsonb and (p_game->'player'->0->'albaAssist' is distinct from 'true'::jsonb or p_game->'player'->0->'attack' is distinct from m.game->'player'->0->'attack' or p_game->'player'->0->'defense' is distinct from m.game->'player'->0->'defense'))
 or (m.b_card->'alba_assist'='true'::jsonb and (p_game->'cpu'->0->'albaAssist' is distinct from 'true'::jsonb or p_game->'cpu'->0->'attack' is distinct from m.game->'cpu'->0->'attack' or p_game->'cpu'->0->'defense' is distinct from m.game->'cpu'->0->'defense')) then return invalid;end if;
 evt:=p_game->'history'->(-1);$new$);
 execute def;
 f:='public.ranked_rematch_v2(uuid)';def:=pg_get_functiondef(f::regprocedure);
 if (length(def)-length(replace(def,$old$c:=((case when m.a=u then m.a_card else m.b_card end)->>'card_id')::int;$old$,'')))/length($old$c:=((case when m.a=u then m.a_card else m.b_card end)->>'card_id')::int;$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 1',f;end if;
 def:=replace(def,$old$c:=((case when m.a=u then m.a_card else m.b_card end)->>'card_id')::int;$old$,$new$c:=((case when m.a=u then m.a_card else m.b_card end)->>'card_id')::int;
 if (case when m.a=u then m.a_card else m.b_card end)->'alba_assist'='true'::jsonb then c:=-c;end if;$new$);
 execute def;
 f:='mushiverse_social_v2.run(uuid,text,text,uuid,uuid,text,integer)';def:=pg_get_functiondef(f::regprocedure);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(u,card_id)$old$,'')))/length($old$mushiverse_friend_duel.owned(u,card_id)$old$)<>2 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 1',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(u,card_id)$old$,$new$mushiverse_online_v2.selected_card(u,card_id)$new$);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 2',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(r.a,(r.a_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(r.a,r.a_card)$new$);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(r.b,(r.b_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(r.b,(r.b_card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 3',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(r.b,(r.b_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(r.b,r.b_card)$new$);
 if (length(def)-length(replace(def,$old$mushiverse_friend_duel.owned(i.sender_id,(r.a_card->>'card_id')::int)$old$,'')))/length($old$mushiverse_friend_duel.owned(i.sender_id,(r.a_card->>'card_id')::int)$old$)<>1 then raise exception 'ALBA_ASSIST_SOURCE_MISMATCH: %, fragment 4',f;end if;
 def:=replace(def,$old$mushiverse_friend_duel.owned(i.sender_id,(r.a_card->>'card_id')::int)$old$,$new$mushiverse_online_v2.revalidate_card(i.sender_id,r.a_card)$new$);
 execute def;
end $patch$;
commit;
