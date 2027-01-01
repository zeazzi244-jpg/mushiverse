\set ON_ERROR_STOP on
do $$begin if current_database()<>'fixture' or current_user<>'fixture' then raise exception 'FIXTURE ONLY';end if;end$$;
create table public.albaseraph_inventory(singleton boolean primary key check(singleton),issued smallint check(issued between 0 and 3));
insert into public.albaseraph_inventory values(true,2);
alter table public.albaseraph_inventory enable row level security;
insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values
 ('A-LR','00000000-0000-4000-8000-000000000005',1,50,'[{"card_id":101,"rarity":"LR","edition":1}]'),
 ('C-classic','00000000-0000-4000-8000-000000000003',1,50,'[{"card_id":3,"rarity":"N"}]'),
 ('C-fake','00000000-0000-4000-8000-000000000003',1,50,'[{"card_id":101,"rarity":"LR","edition":"3"},{"card_id":101,"rarity":"LR","edition":3}]');
insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results) values ('B-LR','00000000-0000-4000-8000-000000000006',1,50,'[{"card_id":101,"rarity":"LR","edition":2}]');
update fixture_audit.snapshot set fingerprints=fixture_audit.protected_fingerprints();
do $$
declare a uuid:='00000000-0000-4000-8000-000000000005';
begin
 if mushiverse_online_v2.alba_assist_enabled() or mushiverse_online_v2.alba_assist_eligible(a) or mushiverse_online_v2.selected_card(a,-1) is not null then raise exception 'assist not OFF';end if;
 if mushiverse_online_v2.selected_card(a,1) is distinct from mushiverse_friend_duel.owned(a,1) then raise exception 'legacy changed';end if;
 if has_function_privilege('authenticated','mushiverse_online_v2.selected_card(uuid,integer)','execute') or has_function_privilege('service_role','mushiverse_online_v2.alba_assist_eligible(uuid)','execute') then raise exception 'private proof exposed';end if;
end$$;
create or replace function mushiverse_online_v2.alba_assist_enabled() returns boolean language sql stable security invoker set search_path='' as 'select true';
do $$
declare a uuid:='00000000-0000-4000-8000-000000000005';b uuid:='00000000-0000-4000-8000-000000000006';c uuid:='00000000-0000-4000-8000-000000000003';
begin
 if not mushiverse_online_v2.alba_assist_eligible(a) or not mushiverse_online_v2.alba_assist_eligible(b) or mushiverse_online_v2.alba_assist_eligible(c) then raise exception 'serial eligibility incorrect';end if;
 if mushiverse_online_v2.selected_card(a,-1)->'alba_assist' is distinct from 'true'::jsonb or mushiverse_online_v2.selected_card(b,-2)->'card_id' is distinct from '2'::jsonb then raise exception 'assist proof not normalized';end if;
 if mushiverse_online_v2.selected_card(c,-3) is not null or mushiverse_online_v2.selected_card(a,-3) is not null or mushiverse_online_v2.selected_card(a,101) is not null or mushiverse_online_v2.selected_card(a,-101) is not null or mushiverse_online_v2.selected_card(a,-2147483648) is not null then raise exception 'unauthorized selection';end if;
end$$;
begin;
insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results) values ('duplicate','00000000-0000-4000-8000-000000000003',1,50,'[{"card_id":101,"rarity":"LR","edition":1}]');
do $$begin if mushiverse_online_v2.alba_assist_eligible('00000000-0000-4000-8000-000000000005') or mushiverse_online_v2.alba_assist_eligible('00000000-0000-4000-8000-000000000003') then raise exception 'duplicate serial accepted';end if;end$$;
rollback;
