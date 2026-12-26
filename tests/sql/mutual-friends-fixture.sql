\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean,raw_app_meta_data jsonb,banned_until timestamptz);
create table public.user_follows(follower_id uuid, followed_id uuid);
insert into public.user_follows values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
insert into auth.users select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,now(),false,case when i=4 then '{}'::jsonb else '{"mushiverse_friends_eligible":true}'::jsonb end,null from generate_series(1,6) i;
\ir ../../supabase/candidates/mutual_friends_v1.sql
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';c uuid:='00000000-0000-4000-8000-000000000003';d uuid:='00000000-0000-4000-8000-000000000004';ac text;bc text;p uuid;r jsonb;
begin
 assert not has_function_privilege('authenticated','public.mutual_friends_v1(uuid,text,text,uuid)','EXECUTE');
 assert not has_function_privilege('anon','public.mutual_friends_v1(uuid,text,text,uuid)','EXECUTE');
 assert has_function_privilege('service_role','public.mutual_friends_v1(uuid,text,text,uuid)','EXECUTE');
 assert not has_table_privilege('service_role','mushiverse_friends.pairs','SELECT');
 assert public.mutual_friends_v1(d,'join')->>'ok'='false';
 assert public.mutual_friends_v1(a,'status')->>'joined'='false';
 ac:=public.mutual_friends_v1(a,'join')->>'code';bc:=public.mutual_friends_v1(b,'join')->>'code';
 perform public.mutual_friends_v1(c,'join');
 assert public.mutual_friends_v1(a,'search',ac)->>'reason'='self';
 assert public.mutual_friends_v1(a,'search',bc)->>'found'='true';
 assert (select count(*) from mushiverse_friends.pairs)=0;
 r:=public.mutual_friends_v1(a,'request',bc);p:=(r->'rows'->0->>'id')::uuid;
 assert r->>'count'='0' and r->'rows'->0->>'direction'='outgoing';
 assert public.mutual_friends_v1(b,'status')->>'pending'='1';
 assert public.mutual_friends_v1(a,'accept',null,p)->>'ok'='false';
 assert public.mutual_friends_v1(c,'accept',null,p)->>'ok'='false';
 assert public.mutual_friends_v1(b,'request',ac)->>'reason'='exists';
 assert public.mutual_friends_v1(b,'accept',null,p)->>'count'='1';
 assert public.mutual_friends_v1(a,'status')->>'count'='1';
 assert public.mutual_friends_v1(b,'accept',null,p)->>'ok'='false';
 assert public.mutual_friends_v1(a,'block',null,p)->'rows'->0->>'state'='blocked';
 assert public.mutual_friends_v1(b,'status')->'rows'='[]'::jsonb;
 assert public.mutual_friends_v1(b,'request',ac)->>'reason'='invalid';
 assert public.mutual_friends_v1(a,'leave')->>'joined'='false';
 assert public.mutual_friends_v1(a,'join')->>'code'<>ac;
 assert public.mutual_friends_v1(a,'status')->'rows'->0->>'state'='blocked';
 assert public.mutual_friends_v1(a,'unblock',null,p)->'rows'='[]'::jsonb;
 update mushiverse_friends.pairs set touched=now()-interval '2 days';
 r:=public.mutual_friends_v1(a,'request',bc);assert (r->'rows'->0->>'id')::uuid<>p;p:=(r->'rows'->0->>'id')::uuid;
 assert public.mutual_friends_v1(b,'reject',null,p)->>'pending'='0';
 assert public.mutual_friends_v1(a,'request',bc)->>'reason'='invalid';
 update mushiverse_friends.pairs set touched=now()-interval '2 days';
 r:=public.mutual_friends_v1(a,'request',bc);p:=(r->'rows'->0->>'id')::uuid;
 assert public.mutual_friends_v1(a,'cancel',null,p)->'rows'='[]'::jsonb;
 -- Use the third member's own fresh request budget for the removal lifecycle.
 r:=public.mutual_friends_v1(c,'request',bc);
 p:=(r->'rows'->0->>'id')::uuid;
 assert public.mutual_friends_v1(b,'accept',null,p)->>'count'='1';
 assert public.mutual_friends_v1(a,'remove',null,p)->>'ok'='false';
 assert public.mutual_friends_v1(c,'remove',null,p)->>'count'='0';
 assert public.mutual_friends_v1(b,'status')->>'count'='0';
 assert public.mutual_friends_v1(b,'request',public.mutual_friends_v1(c,'status')->>'code')->>'reason'='invalid';
 for i in 1..7 loop
   perform public.mutual_friends_v1(c,'search',bc);
 end loop;
 assert public.mutual_friends_v1(c,'request',bc)->>'reason'='rate_limited';
 assert (select count(*) from public.user_follows)=1;
 assert not exists(select 1 from mushiverse_friends.members where uid=d);
end $$;
select public.mutual_friends_v1('00000000-0000-4000-8000-000000000005','join');
select public.mutual_friends_v1('00000000-0000-4000-8000-000000000006','join');
