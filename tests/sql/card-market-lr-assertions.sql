do $$
declare
  u uuid := '90000000-0000-4000-8000-000000000001';
  r jsonb;
begin
  for i in 1..3 loop
    r:=public.draw_with_purchased_gacha_coins_and_lr(i::text,u,1);
    assert r->'results'->0->>'rarity'='LR';
    assert r->'results'->0->>'edition'=i::text;
    assert public.draw_with_purchased_gacha_coins_and_lr(i::text,u,1)->'results'=r->'results';
  end loop;
  r:=public.draw_with_purchased_gacha_coins_and_lr('4',u,1);
  assert r->'results'->0->>'rarity'='N';
  assert (select issued from public.albaseraph_inventory)=3;
  assert not has_function_privilege('authenticated','public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer)','execute');
  assert not exists (select 1 from mushiverse_market.species where title like '%アルバセラフ%');
end $$;
rollback;
