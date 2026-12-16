-- DISPOSABLE Supabase/Postgres only. Apply the unified earned gacha migration to the disposable DB first.
-- Opt in using SET mushiverse.fixture = 'on' on that disposable connection.
-- Installs deterministic RNG inside a transaction and rolls back all changes.
begin;
do $$begin
  if current_setting('mushiverse.fixture',true) is distinct from 'on' then
    raise exception 'Disposable fixture opt-in is required';
  end if;
end$$;
create temp sequence mv_fixture_rng start 1;
create or replace function public.secure_gacha_uniform()
returns double precision language sql set search_path = '' as $$
  select case (pg_catalog.nextval('pg_temp.mv_fixture_rng'::regclass)-1)%3
    when 0 then 0.9 when 1 then 0.4 else 0.0 end::double precision
$$;
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 d1 text:=gen_random_uuid()::text; d2 text:=gen_random_uuid()::text;
 d3 text:=gen_random_uuid()::text; d4 text:=gen_random_uuid()::text;
 r jsonb;
begin
 insert into auth.users(id,aud,role,email) values
  (a,'authenticated','authenticated',a::text||'@fixture.invalid'),
  (b,'authenticated','authenticated',b::text||'@fixture.invalid');
 r:=public.claim_earned_gacha_bonus_v1(a);
 if r->>'reward' is distinct from '12' then raise exception 'first daily claim';end if;
 r:=public.claim_earned_gacha_bonus_v1(a);
 if r->>'reward' is distinct from '0' or r->>'free_balance' is distinct from '12' then raise exception 'daily claim replay';end if;

 -- Test-only fixture balances and stock, never a live grant/issue.
 update public.gacha_earned_wallets set balance=150 where user_id=a;
 insert into public.gacha_coin_wallets(user_id,balance) values(b,100);
 update public.albaseraph_inventory set issued=1,distribution_enabled=true where singleton;
 r:=public.draw_unified_gacha_v1(d1,a,1,false,false);
 if r->'results'->0->>'edition' is distinct from '2' or r->>'free_balance' is distinct from '100' then
   raise exception 'free LR issuance or debit';end if;
 r:=public.draw_unified_gacha_v1(d1,a,1,true,false);
 if r->>'replayed' is distinct from 'true' or r->'results'->0->>'edition' is distinct from '2' or r->>'free_balance' is distinct from '100' then
   raise exception 'replay must not charge or reissue';end if;
 r:=public.draw_unified_gacha_v1(d2,b,1,true,false);
 if r->'results'->0->>'edition' is distinct from '3' or r->>'paid_balance' is distinct from '50' then
   raise exception 'paid and free must share a serial inventory';end if;
 r:=public.draw_unified_gacha_v1(d3,a,1,false,false);
 if r->'results'->0->>'rarity'='LR' or r->>'free_balance' is distinct from '50' then
   raise exception 'sold-out LR must not issue';end if;
 if (select issued from public.albaseraph_inventory where singleton)<>3 then
   raise exception 'global cap';end if;
 r:=public.draw_unified_gacha_v1(d4,b,1,false,true);
 if r->>'reason' is distinct from 'draw_receipt_not_found' then raise exception 'receipt only';end if;
 r:=public.draw_unified_gacha_v1(d4,b,1,false,false);
 if r->>'reason' is distinct from 'insufficient_balance' or
   (select balance from public.gacha_coin_wallets where user_id=b)<>50 then
   raise exception 'paid gate bypass';end if;
 if has_function_privilege('authenticated','public.draw_unified_gacha_v1(text,uuid,integer,boolean,boolean)','EXECUTE')
   or has_table_privilege('authenticated','public.gacha_earned_wallets','UPDATE') then
   raise exception 'client privilege leak';end if;
 raise notice 'unified gacha fixture passed';
end$$;
rollback;
