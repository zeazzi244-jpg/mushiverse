-- CANDIDATE ONLY. Never apply automatically or to a live database.
-- Proposed JPY values are placeholders, not Apple-confirmed price points.
BEGIN;
DO $candidate$
DECLARE existing jsonb;
BEGIN
  SELECT jsonb_agg(to_jsonb(c) ORDER BY product_id) INTO existing FROM public.apple_coin_pack_catalog c;
  IF (SELECT count(*) FROM public.apple_coin_pack_catalog) <> 7 OR EXISTS (
    SELECT 1 FROM (VALUES (100,160),(300,320),(500,480),(1200,980),(2500,1800),(5500,3600),(12000,7800)) AS v(coins,price)
    WHERE NOT EXISTS (SELECT 1 FROM public.apple_coin_pack_catalog
      WHERE product_id='mushiverse.coins.'||v.coins AND coins=v.coins AND planned_price_jpy=v.price)
  ) THEN RAISE EXCEPTION 'existing catalog drift; manual review required'; END IF;
  INSERT INTO public.apple_coin_pack_catalog(product_id,coins,planned_price_jpy,is_sale_enabled) VALUES
    ('mushiverse.coins.24000',24000,15000,false),
    ('mushiverse.coins.48000',48000,30000,false);
  IF (SELECT jsonb_agg(to_jsonb(c) ORDER BY product_id) FROM public.apple_coin_pack_catalog c
      WHERE coins NOT IN (24000,48000)) IS DISTINCT FROM existing
    OR EXISTS (SELECT 1 FROM public.apple_coin_pack_catalog WHERE coins IN (24000,48000) AND is_sale_enabled)
  THEN RAISE EXCEPTION 'existing rows changed or candidate enabled'; END IF;
END;
$candidate$;
COMMIT;
