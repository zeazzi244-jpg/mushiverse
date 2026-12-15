-- Disposable CI only. Called after both schema and sequential fixture are verified.
do $$begin
 if current_setting('mushiverse.fixture',true) is distinct from 'on' then raise exception 'Disposable fixture opt-in required';end if;
end$$;
create or replace function public.secure_gacha_uniform()
returns double precision language plpgsql set search_path = '' as $$
declare v integer:=coalesce(nullif(current_setting('mushiverse.test_rng',true),'')::integer,0);
begin
 perform pg_catalog.set_config('mushiverse.test_rng',(v+1)::text,true);
 return case v%3 when 0 then 0.9 when 1 then 0.4 else 0.0 end;
end$$;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into public.gacha_earned_wallets(user_id,balance) values('11111111-1111-4111-8111-111111111111',50);
insert into public.gacha_coin_wallets(user_id,balance) values('22222222-2222-4222-8222-222222222222',50);
update public.albaseraph_inventory set issued=2,distribution_enabled=true where singleton;
