\set ON_ERROR_STOP on
\ir mutual-friends-fixture.sql
create table public.gacha_earned_draws(draw_id text primary key,user_id uuid not null references auth.users(id),draw_count integer not null,coins_spent integer not null,results jsonb not null,created_at timestamptz not null default now());
create table public.gacha_paid_draws(like public.gacha_earned_draws including all);
insert into public.gacha_earned_draws(draw_id,user_id,draw_count,coins_spent,results) values
 ('A1','00000000-0000-4000-8000-000000000005',1,50,'[{"card_id":1,"rarity":"N"}]'),
 ('A2','00000000-0000-4000-8000-000000000005',1,50,'[{"card_id":1,"rarity":"R"}]');
insert into public.gacha_paid_draws(draw_id,user_id,draw_count,coins_spent,results) values
 ('B1','00000000-0000-4000-8000-000000000006',1,50,'[{"card_id":2,"rarity":"N"}]');
\ir ../../supabase/candidates/friend_duel_v1.sql
do $$
declare a uuid:='00000000-0000-4000-8000-000000000005';b uuid:='00000000-0000-4000-8000-000000000006';code text;pair uuid;r jsonb;
begin
 select m.code into code from mushiverse_friends.members m where uid=b;
 r:=public.mutual_friends_v1(a,'request',code);
 pair:=(r->'rows'->0->>'id')::uuid;
 assert public.mutual_friends_v1(b,'accept',null,pair)->>'count'='1';
 assert not has_function_privilege('authenticated','public.friend_duel_v1(uuid,text,uuid,uuid,integer,integer,text,boolean,integer,jsonb)','EXECUTE');
 assert not has_table_privilege('service_role','mushiverse_friend_duel.matches','SELECT');
end$$;
