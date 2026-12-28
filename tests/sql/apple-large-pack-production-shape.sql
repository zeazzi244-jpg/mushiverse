-- Isolated CI fixture only. Reproduce current catalog metadata shape.
ALTER TABLE public.apple_coin_pack_catalog ADD COLUMN planned_price_jpy integer;
ALTER TABLE public.apple_coin_pack_catalog ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
UPDATE public.apple_coin_pack_catalog c SET planned_price_jpy = v.price
FROM (VALUES (100,160),(300,320),(500,480),(1200,980),(2500,1800),(5500,3600),(12000,7800)) AS v(coins,price)
WHERE c.coins=v.coins;
ALTER TABLE public.apple_coin_pack_catalog ALTER COLUMN planned_price_jpy SET NOT NULL;
