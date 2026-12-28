\set ON_ERROR_STOP on
-- DISPOSABLE DATABASE ONLY. Never apply to production.
do $$begin
 if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;
end$$;
grant execute on function public.mutual_friends_v1(uuid,text,text,uuid) to service_role;
grant execute on function public.friend_duel_v1(uuid,text,uuid,uuid,integer,integer,text,boolean,integer,jsonb) to service_role;
grant execute on function public.battle_private_lobby_v2(text,int,text) to authenticated;
grant execute on function public.battle_private_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb) to service_role;
grant execute on function public.battle_private_lobby_v2(text,int,text) to authenticated;
grant execute on function public.ranked_lobby_v2(text,int),public.ranked_read_v2(text,int) to authenticated;
grant execute on function public.battle_private_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb),
 public.battle_ranked_combat_v2(uuid,text,uuid,int,text,boolean,int,jsonb) to service_role;
grant execute on function public.ranked_rematch_v2(uuid) to authenticated;
grant execute on function public.ranked_lobby_v2(text,int) to authenticated;
grant execute on function public.ranked_visibility_v2(text,boolean,boolean),public.ranked_read_v2(text,int) to authenticated;
grant execute on function public.qualify_invite_reward(uuid,text) to service_role;
grant execute on function public.get_social_overview(),public.search_user_by_friend_code(text),public.send_friend_request(text),public.respond_friend_request(uuid,text),
 public.remove_friend(uuid),public.block_user(uuid),public.unblock_user(uuid),public.update_presence_visibility(text),
 public.invite_friend_to_battle(uuid,int),public.respond_battle_invite(uuid,text,int),public.request_friend_rematch(uuid),public.submit_invite_code(text) to authenticated;
-- Reproduce old fixture's mutual-friend pair, only in disposable DB.
do $$
declare a uuid:='00000000-0000-4000-8000-000000000005';b uuid:='00000000-0000-4000-8000-000000000006';code text;pair uuid;r jsonb;
begin
 perform public.mutual_friends_v1(a,'join');perform public.mutual_friends_v1(b,'join');
 select m.code into code from mushiverse_friends.members m where uid=b;
 r:=public.mutual_friends_v1(a,'request',code);
 pair:=(r->'rows'->0->>'id')::uuid;
 if public.mutual_friends_v1(b,'accept',null,pair)->>'count'<>'1' then raise exception 'fixture friend setup';end if;
end$$;
