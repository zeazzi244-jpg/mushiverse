do $$
declare lr_count integer; edition_count integer;
begin
 select count(*) filter(where c->>'rarity'='LR'),
   count(*) filter(where c->>'rarity'='LR' and c->>'edition'='3')
 into lr_count,edition_count
 from (
   select results from public.gacha_earned_draws
   union all select results from public.gacha_paid_draws
 ) d cross join lateral jsonb_array_elements(results) c;
 if lr_count<>1 or edition_count<>1 or (select issued from public.albaseraph_inventory where singleton)<>3 then
  raise exception 'concurrent cross-source stock/serial invariant';end if;
 if (select balance from public.gacha_earned_wallets where user_id='11111111-1111-4111-8111-111111111111')<>0
  or (select balance from public.gacha_coin_wallets where user_id='22222222-2222-4222-8222-222222222222')<>0 then
  raise exception 'draw debit invariant';end if;
end$$;
