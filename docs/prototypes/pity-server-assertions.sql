-- DISPOSABLE DATABASE ONLY. Insert before the candidate's final rollback.
-- Requires synthetic auth fixture users with these IDs, not real accounts.
do $tests$
declare
  u uuid := '00000000-0000-4000-8000-000000000001';
  other_user uuid := '00000000-0000-4000-8000-000000000002';
  normal jsonb := '[{"card_id":1,"rarity":"N"}]';
  batch jsonb;
  result jsonb;
  lr jsonb := '[{"card_id":101,"rarity":"LR","edition":1}]';
  i int;
begin
  if mv_pity_candidate.apply_draw(u,normal)<>normal or mv_pity_candidate.read_counter(u) is not null then
    raise exception 'disabled gate changed result';
  end if;
  if exists(select 1 from mv_pity_candidate.counters) then raise exception 'disabled gate wrote state'; end if;
  update mv_pity_candidate.settings set enabled=true where singleton;
  if mv_pity_candidate.read_counter(u)->>'sr_remaining'<>'30' then raise exception 'initial SR counter'; end if;
  select pg_catalog.jsonb_agg(normal->0) into batch from pg_catalog.generate_series(1,10);
  for i in 1..10 loop
    result:=mv_pity_candidate.apply_draw(u,batch);
    if i in (3,6,9) and result->9->>'rarity'<>'SR' then raise exception 'SR boundary'; end if;
    if i=10 and result->9->>'rarity'<>'SSR' then raise exception 'SSR boundary'; end if;
  end loop;
  if mv_pity_candidate.read_counter(u)->>'ssr_remaining'<>'100' then raise exception 'SSR reset'; end if;
  if mv_pity_candidate.read_counter(other_user)->>'ssr_remaining'<>'100' then raise exception 'account isolation'; end if;
  update mv_pity_candidate.counters set sr_misses=29,ssr_misses=99 where user_id=u;
  if mv_pity_candidate.apply_draw(u,lr)<>lr then raise exception 'LR changed'; end if;
  begin
    perform mv_pity_candidate.apply_draw(u,'[{"card_id":101,"rarity":"LR","edition":4}]');
    raise exception 'expected invalid_natural_lr';
  exception when raise_exception then
    if sqlerrm<>'invalid_natural_lr' then raise; end if;
  end;
  if mv_pity_candidate.read_counter(u)->>'sr_remaining'<>'30' then raise exception 'invalid outcome advanced counter'; end if;
  if pg_catalog.has_function_privilege('authenticated','mv_pity_candidate.apply_draw(uuid,jsonb)','EXECUTE')
    or pg_catalog.has_function_privilege('anon','mv_pity_candidate.apply_draw(uuid,jsonb)','EXECUTE')
    or pg_catalog.has_function_privilege('service_role','mv_pity_candidate.apply_draw(uuid,jsonb)','EXECUTE') then
    raise exception 'helper leaked execute grant';
  end if;
end
$tests$;
