insert into auth.users(id, raw_app_meta_data) values
 ('50000000-0000-4000-8000-000000000001','{}'),
 ('50000000-0000-4000-8000-000000000002','{}'),
 ('50000000-0000-4000-8000-000000000003','{}');
insert into mushiverse_market.members(user_id, adult_verified) select id,true from auth.users where id::text like '50000000-0000-4000-8000-%';
select public.market_issue_card('60000000-0000-4000-8000-000000000001','AI-001','50000000-0000-4000-8000-000000000001');
select public.market_grant_free_points('70000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002',20,'pilot_grant');
select public.market_grant_free_points('70000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000003',20,'pilot_grant');
update mushiverse_market.controls set enabled=true where market='game';
set role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',false);
select public.market_write('list','80000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001',null,15);
