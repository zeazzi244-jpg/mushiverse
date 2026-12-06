-- A test fixture only. The underlying wallet and random sampler are synthetic.
do $$
declare
  first_player constant uuid := '90000000-0000-4000-8000-000000000001';
  second_player constant uuid := '90000000-0000-4000-8000-000000000002';
  third_player constant uuid := '90000000-0000-4000-8000-000000000003';
  r jsonb;
  replay jsonb;
begin
  assert (select count(*) from public.albaseraph_inventory) = 1, 'one global inventory row';
  assert (select issued from public.albaseraph_inventory) = 0, 'initial inventory is empty';

  -- A ten-draw allocates at most three serials without changing the remaining base cards.
  begin
    r := public.draw_with_purchased_gacha_coins_and_lr('rollback', first_player, 10);
    assert jsonb_array_length(r->'results') = 10;
    assert (select array_agg((value->>'edition')::int order by (value->>'edition')::int)
      from jsonb_array_elements(r->'results') where value->>'rarity' = 'LR') = array[1,2,3];
    assert (select count(*) from jsonb_array_elements(r->'results')
      where value = '{"card_id":1,"rarity":"N"}'::jsonb) = 7;
    raise exception using errcode = 'ZX001', message = 'fixture rollback';
  exception when sqlstate 'ZX001' then
    null;
  end;
  assert (select issued from public.albaseraph_inventory) = 0, 'failed draw consumed no serial';
  assert not exists (select 1 from public.gacha_paid_draws where draw_id = 'rollback'), 'failed draw left no receipt';

  r := public.draw_with_purchased_gacha_coins_and_lr('first', first_player, 1);
  assert r->'results' = '[{"card_id":101,"rarity":"LR","edition":1}]'::jsonb;
  replay := public.draw_with_purchased_gacha_coins_and_lr('first', first_player, 1);
  assert replay->'replayed' = 'true'::jsonb and replay->'results' = r->'results', 'receipt replay preserves serial';
  assert (select issued from public.albaseraph_inventory) = 1, 'replay must not consume inventory';

  -- Removing a synthetic retained receipt does not make a serial available again.
  delete from public.gacha_paid_draws where draw_id = 'first' and user_id = first_player;
  assert (select issued from public.albaseraph_inventory) = 1, 'receipt deletion must not restore inventory';

  r := public.draw_with_purchased_gacha_coins_and_lr('second', second_player, 1);
  assert r->'results' = '[{"card_id":101,"rarity":"LR","edition":2}]'::jsonb;
  r := public.draw_with_purchased_gacha_coins_and_lr('third', third_player, 1);
  assert r->'results' = '[{"card_id":101,"rarity":"LR","edition":3}]'::jsonb;
  r := public.draw_with_purchased_gacha_coins_and_lr('sold-out', first_player, 1);
  assert r->'results' = '[{"card_id":1,"rarity":"N"}]'::jsonb, 'sellout preserves the base card';
  assert (select issued from public.albaseraph_inventory) = 3, 'global cap shared across accounts';
  assert not has_function_privilege('anon','public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer)','execute');
  assert not has_function_privilege('authenticated','public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer)','execute');
  assert has_function_privilege('service_role','public.draw_with_purchased_gacha_coins_and_lr(text,uuid,integer)','execute');
  assert not has_table_privilege('service_role','public.albaseraph_inventory','insert,update,delete');
  assert not has_table_privilege('authenticated','public.albaseraph_inventory','insert,update,delete');
  assert not exists (select 1 from mushiverse_market.species where title like '%アルバセラフ%');
end $$;
rollback;
