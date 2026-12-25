-- MUSHIVERSE referral foundation. NOT applied to production by this commit.
-- Reward policy: 50 earned (never purchased) coins each, max 10 rewarded referrals
-- per referrer per UTC calendar month; 1 successful invite per new account.
-- Claims remain pending until independent server-side qualification checks.
create table if not exists public.referral_codes (
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null unique check (code ~ '^MV-[A-F0-9]{12}$'),
 created_at timestamptz not null default now()
);
alter table public.referral_codes enable row level security;
revoke all on public.referral_codes from public, anon, authenticated;
grant select on public.referral_codes to authenticated;
create policy referral_codes_read_self on public.referral_codes
 for select to authenticated using (user_id = (select auth.uid()));

-- Existing public.referral_claims already has a unique referred_user_id.
-- Prevent direct client mutation of claims, including forged qualification.
revoke all on public.referral_claims from anon, authenticated;
grant select on public.referral_claims to authenticated;
create policy referral_claims_read_participants on public.referral_claims
 for select to authenticated
 using (referrer_id=(select auth.uid()) or referred_user_id=(select auth.uid()));

create or replace function public.my_referral_code_v1() returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_code text;
begin
 if v_user is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
   raise exception 'Verified sign-in required';
 end if;
 -- Deterministic, unguessable-to-casual-users code from a UUID; no personal info.
 v_code := 'MV-' || upper(substr(replace(v_user::text,'-',''),1,12));
 insert into public.referral_codes(user_id,code) values(v_user,v_code)
 on conflict(user_id) do nothing;
 return (select code from public.referral_codes where user_id=v_user);
end; $$;
revoke all on function public.my_referral_code_v1() from public, anon;
grant execute on function public.my_referral_code_v1() to authenticated;

create or replace function public.submit_referral_code_v1(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_referrer uuid; v_count int;
begin
 if v_user is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
  raise exception 'Verified sign-in required';
 end if;
 if p_code is null or p_code !~ '^MV-[A-F0-9]{12}$' then raise exception 'Invalid code'; end if;
 select user_id into v_referrer from public.referral_codes where code=p_code;
 if v_referrer is null or v_referrer=v_user then raise exception 'Invalid referral'; end if;
 -- Serialize referral submissions per referrer to enforce the cap under concurrency.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_referrer::text,4711));
 select count(*) into v_count from public.referral_claims
 where referrer_id=v_referrer and created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'
 and created_at<(date_trunc('month',now() at time zone 'UTC')+interval '1 month') at time zone 'UTC'
 and status in ('pending','qualified','rewarded');
 if v_count>=10 then raise exception 'Monthly referral limit reached'; end if;
 -- Only newly created accounts may submit; prevents existing users farming rewards.
 if not exists(select 1 from auth.users where id=v_user and created_at>now()-interval '7 days') then
  raise exception 'Referral registration window closed';
 end if;
 insert into public.referral_claims(referrer_id,referred_user_id,code,status)
 values(v_referrer,v_user,p_code,'pending')
 on conflict(referred_user_id) do nothing;
 if not found then raise exception 'Referral already submitted'; end if;
 return 'pending';
end; $$;
revoke all on function public.submit_referral_code_v1(text) from public, anon;
grant execute on function public.submit_referral_code_v1(text) to authenticated;

-- IMPORTANT: No crediting function is exposed. A separate, audited server-side
-- qualification and idempotent two-wallet transaction is required before launch.
-- Never update paid wallets or Apple IAP tables from referral code submission.
