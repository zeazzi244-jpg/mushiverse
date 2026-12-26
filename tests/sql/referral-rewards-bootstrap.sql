-- Disposable fixture only. Use the existing production-compatible wallet bootstrap first.
alter table auth.users add column created_at timestamptz not null default now(),
 add column email_confirmed_at timestamptz,add column is_anonymous boolean;
insert into auth.users(id,email,created_at,email_confirmed_at,is_anonymous) values
 ('10100000-0000-4000-8000-000000000001','invite@example.test',now()-interval '2 months',now(),false),
 ('10100000-0000-4000-8000-000000000002','new@example.test',now(),now(),false),
 ('10100000-0000-4000-8000-000000000003','duplicate@example.test',now(),now(),false),
 ('10100000-0000-4000-8000-000000000004','old@example.test',now()-interval '2 months',now(),false),
 ('10100000-0000-4000-8000-000000000005','unverified@example.test',now(),null,false),
 ('10100000-0000-4000-8000-000000000006','limited@example.test',now(),now(),false),
 ('10100000-0000-4000-8000-000000000007','overflow@example.test',now(),now(),false),
 ('10100000-0000-4000-8000-000000000008','overflow-invitee@example.test',now(),now(),false),
 ('10100000-0000-4000-8000-000000000009','race-inviter@example.test',now(),now(),false),
 ('10100000-0000-4000-8000-000000000010','race-invitee@example.test',now(),now(),false),
 ('10100000-0000-4000-8000-000000000011','retired@example.test',now(),now(),false);
insert into public.gacha_earned_wallets(user_id,balance) values
 ('10100000-0000-4000-8000-000000000001',100),
 ('10100000-0000-4000-8000-000000000002',3),
 ('10100000-0000-4000-8000-000000000007',9223372036854775800);
insert into public.gacha_coin_wallets(user_id,balance) values
 ('10100000-0000-4000-8000-000000000001',700),('10100000-0000-4000-8000-000000000002',20);
