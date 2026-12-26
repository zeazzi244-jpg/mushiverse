-- Disposable only, reproduce actual missing 30/100 server guarantee before candidate.
begin;
do $$begin
 if current_database()<>'fixture' or current_user<>'fixture' or current_setting('mushiverse.fixture',true) is distinct from 'on' then raise exception 'fixture required';end if;
end$$;
create or replace function public.secure_gacha_uniform() returns double precision
language sql volatile set search_path='' as $$ select 0.9::double precision $$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r jsonb; i integer;
begin
 insert into auth.users(id,aud,role,email) values(a,'authenticated','authenticated','baseline-a@fixture.invalid'),(b,'authenticated','authenticated','baseline-b@fixture.invalid');
 insert into public.gacha_earned_wallets(user_id,balance) values(a,4500);
 insert into public.gacha_coin_wallets(user_id,balance) values(b,4500);
 update public.albaseraph_inventory set distribution_enabled=false where singleton;
 for i in 1..10 loop
  r:=public.draw_unified_gacha_v1(gen_random_uuid()::text,a,10,false,false);
  if r->>'ok' is distinct from 'true' or jsonb_array_length(r->'results')<>10 or exists(select 1 from jsonb_array_elements(r->'results') e where e->>'rarity'<>'N') then raise exception 'baseline changed: earned result';end if;
  r:=public.draw_unified_gacha_v1(gen_random_uuid()::text,b,10,true,false);
  if r->>'ok' is distinct from 'true' or jsonb_array_length(r->'results')<>10 or exists(select 1 from jsonb_array_elements(r->'results') e where e->>'rarity'<>'N') then raise exception 'baseline changed: purchased result';end if;
 end loop;
 if (select balance from public.gacha_earned_wallets where user_id=a)<>0 or (select balance from public.gacha_coin_wallets where user_id=b)<>0 then raise exception 'baseline debit mismatch';end if;
 raise notice 'RELEASE BLOCKER reproduced: earned 100/100 N, purchased 100/100 N; neither 30 SR nor 100 SSR guarantee.';
end$$;
rollback;
