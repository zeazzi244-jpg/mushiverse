-- Supply deterministic base rolls in an isolated database so the test can
-- exercise the real LR allocator, including the rare branch and sellout.
begin;
create table public.gacha_paid_draws (
  draw_id text not null,
  user_id uuid not null,
  results jsonb not null,
  primary key(draw_id,user_id)
);
create function public.secure_gacha_uniform() returns double precision language sql as $$select 0::double precision$$;
create function public.draw_with_purchased_gacha_coins(p_draw_id text,p_user_id uuid,p_count integer)
returns jsonb language plpgsql as $$
declare card jsonb; replay boolean;
begin
  select results into card from public.gacha_paid_draws where draw_id=p_draw_id and user_id=p_user_id;
  replay:=found;
  if not replay then
    select jsonb_agg('{"card_id":1,"rarity":"N"}'::jsonb) into card
    from generate_series(1, p_count);
    insert into public.gacha_paid_draws values(p_draw_id,p_user_id,card);
  end if;
  return jsonb_build_object('ok',true,'replayed',replay,'results',card);
end $$;
