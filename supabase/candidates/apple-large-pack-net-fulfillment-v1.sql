-- CANDIDATE ONLY: never apply automatically or to live database.
-- Preserve actual installed function bodies and ACLs. Only the denomination
-- allowlist on the authorized checkout/refund path is widened. No new permits,
-- sales, catalog exposure or legacy fulfillment are enabled here.
BEGIN;
DO $candidate$
DECLARE sig text;
DECLARE def text;
DECLARE needle text := '(100,300,500,1200,2500,5500,12000)';
BEGIN
  IF (SELECT count(*) FROM public.apple_coin_pack_catalog WHERE
      (product_id,coins) IN (('mushiverse.coins.24000',24000),('mushiverse.coins.48000',48000)) AND NOT is_sale_enabled) <> 2
  THEN RAISE EXCEPTION 'candidate catalog must be exclusively OFF'; END IF;
  FOREACH sig IN ARRAY ARRAY[
    'public.settle_authorized_apple_coin_checkout(uuid,uuid,text,text,timestamptz)',
    'public.settle_authorized_apple_coin_net_checkout(uuid,uuid,text,text,timestamptz,timestamptz)',
    'public.record_verified_apple_coin_disposition(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean)',
    'public.apply_verified_apple_coin_refund(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean,integer)'
  ] LOOP
    SELECT pg_get_functiondef(sig::regprocedure) INTO def;
    IF def IS NULL OR length(def)-length(replace(def,needle,'')) <> length(needle)
    THEN RAISE EXCEPTION 'unexpected installed function: %',sig; END IF;
    EXECUTE replace(def,needle,'(100,300,500,1200,2500,5500,12000,24000,48000)');
  END LOOP;
END;
$candidate$;
COMMIT;
