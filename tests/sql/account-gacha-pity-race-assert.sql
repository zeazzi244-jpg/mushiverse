do $$
declare owner_id uuid:='33333333-3333-4333-8333-333333333333'; receipts bigint;
begin
 select count(*) into receipts from (
  select user_id from public.gacha_earned_draws where user_id=owner_id
  union all select user_id from public.gacha_paid_draws where user_id=owner_id
 ) q;
 if receipts<>1 or
   (select coalesce((select balance from public.gacha_coin_wallets where user_id=owner_id),0) + coalesce((select balance from public.gacha_earned_wallets where user_id=owner_id),0))<>50 or
   (select new_draws from mv_pity_candidate.counters where user_id=owner_id)<>1
 then raise exception 'cross-wallet race: duplicate receipt, debit or pity update';end if;
 raise notice 'concurrent same-ID route switching: exactly one receipt, one debit, one counter increment';
end$$;
