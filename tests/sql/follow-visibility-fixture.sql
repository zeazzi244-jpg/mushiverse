-- V60 follow visibility: disposable PostgreSQL only. Do not run on production.
-- Set mushiverse.fixture = 'on' in your disposable session before running.
-- No production roles, tables or data are referenced; all changes roll back.
-- Keep PR #61 in draft unless the public-profile count behavior and already
-- released clients are handled independently of the new self-scoped list.
begin;
do $$
begin
  if current_setting('mushiverse.fixture', true) is distinct from 'on' then
    raise exception 'Disposable fixture opt-in is required';
  end if;
end $$;

create role v60_fixture_anon nologin;
create role v60_fixture_user nologin;
create schema v60_follow_fixture;
grant usage on schema v60_follow_fixture to v60_fixture_anon, v60_fixture_user;

create function v60_follow_fixture.account_id() returns integer
language sql stable security invoker set search_path = ''
as $$ select nullif(current_setting('mushiverse.fixture_account', true), '')::integer $$;

create function v60_follow_fixture.assert_count(label text, actual bigint, expected bigint) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if actual is distinct from expected then
    raise exception '%: expected %, observed %', label, expected, actual;
  end if;
  raise notice '%: pass', label;
end;
$$;

create table v60_follow_fixture.user_follows (
  follower_id integer not null,
  followed_id integer not null,
  primary key (follower_id, followed_id)
);
insert into v60_follow_fixture.user_follows values (10,20), (20,40), (30,20), (50,60);
alter table v60_follow_fixture.user_follows enable row level security;
grant select on v60_follow_fixture.user_follows to v60_fixture_anon, v60_fixture_user;
grant insert, delete on v60_follow_fixture.user_follows to v60_fixture_user;

create policy fixture_read on v60_follow_fixture.user_follows for select
to v60_fixture_anon, v60_fixture_user using (true);
create policy fixture_follow on v60_follow_fixture.user_follows for insert
to v60_fixture_user with check (follower_id = (select v60_follow_fixture.account_id()) and follower_id <> followed_id);
create policy fixture_unfollow on v60_follow_fixture.user_follows for delete
to v60_fixture_user using (follower_id = (select v60_follow_fixture.account_id()));

-- Stage a versioned counts-only contract alongside the unchanged old client.
create table v60_follow_fixture.public_profiles (id integer primary key);
insert into v60_follow_fixture.public_profiles values (20);
create function v60_follow_fixture.public_follow_counts_v1(profile integer)
returns table(followers bigint, following bigint)
language sql stable security definer set search_path = ''
as $$
  select (select count(*) from v60_follow_fixture.user_follows where followed_id=p.id),
         (select count(*) from v60_follow_fixture.user_follows where follower_id=p.id)
  from v60_follow_fixture.public_profiles p where p.id=profile
$$;
revoke all on function v60_follow_fixture.public_follow_counts_v1(integer) from public;
grant execute on function v60_follow_fixture.public_follow_counts_v1(integer) to v60_fixture_anon,v60_fixture_user;

-- Old profile card queries still expect global inbound/outbound totals.
set local role v60_fixture_user;
set local mushiverse.fixture_account = '10';
select v60_follow_fixture.assert_count('legacy public profile inbound count', (select count(follower_id) from v60_follow_fixture.user_follows where followed_id=20), 2);
select v60_follow_fixture.assert_count('legacy public profile outbound count', (select count(followed_id) from v60_follow_fixture.user_follows where follower_id=20), 1);
reset role;

select v60_follow_fixture.assert_count('aggregate before row restriction', (select followers from v60_follow_fixture.public_follow_counts_v1(20)),2);

-- Candidate policy only; never apply it as-is to a live app on old clients.
drop policy fixture_read on v60_follow_fixture.user_follows;
create policy fixture_read on v60_follow_fixture.user_follows for select
to v60_fixture_user using (
  (select v60_follow_fixture.account_id()) in (follower_id, followed_id)
);

set local role v60_fixture_anon;
select v60_follow_fixture.assert_count('anonymous users receive no edges', (select count(*) from v60_follow_fixture.user_follows), 0);
reset role;

set local role v60_fixture_user;
set local mushiverse.fixture_account = '';
select v60_follow_fixture.assert_count('missing identity receives no edges', (select count(*) from v60_follow_fixture.user_follows), 0);
set local mushiverse.fixture_account = '20';
select v60_follow_fixture.assert_count('own followers', (select count(*) from v60_follow_fixture.user_follows where followed_id=20), 2);
select v60_follow_fixture.assert_count('own following', (select count(*) from v60_follow_fixture.user_follows where follower_id=20), 1);
select v60_follow_fixture.assert_count('unrelated relationships remain private', (select count(*) from v60_follow_fixture.user_follows where follower_id=50), 0);

set local mushiverse.fixture_account = '10';
select v60_follow_fixture.assert_count('legacy public inbound count would be incomplete', (select count(follower_id) from v60_follow_fixture.user_follows where followed_id=20), 1);
select v60_follow_fixture.assert_count('legacy public outbound count would be incomplete', (select count(followed_id) from v60_follow_fixture.user_follows where follower_id=20), 0);
select v60_follow_fixture.assert_count('aggregate inbound survives row restriction', (select followers from v60_follow_fixture.public_follow_counts_v1(20)),2);
select v60_follow_fixture.assert_count('aggregate outbound survives row restriction', (select following from v60_follow_fixture.public_follow_counts_v1(20)),1);
select v60_follow_fixture.assert_count('private profile has no aggregate row', (select count(*) from v60_follow_fixture.public_follow_counts_v1(50)),0);
with added as (insert into v60_follow_fixture.user_follows values (10,40) returning follower_id)
select v60_follow_fixture.assert_count('own follow stays available', (select count(*) from added), 1);
with removed as (delete from v60_follow_fixture.user_follows where follower_id=10 and followed_id=40 returning follower_id)
select v60_follow_fixture.assert_count('own unfollow stays available', (select count(*) from removed), 1);
reset role;
rollback;
