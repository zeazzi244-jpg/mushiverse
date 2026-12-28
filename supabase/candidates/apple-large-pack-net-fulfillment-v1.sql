-- CANDIDATE ONLY: never apply automatically or to live database.
-- Preserve actual installed function bodies and ACLs. Only the denomination
-- allowlist on the authorized checkout/refund path is widened. No new permits,
-- sales, catalog exposure or legacy fulfillment are enabled here.
BEGIN;
DO $candidate$
DECLARE
  sig text;
  def text;
  needle text := '(100,300,500,1200,2500,5500,12000)';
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
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.apple_coin_refund_wallet_adjustments'::regclass
      AND conname='apple_coin_refund_wallet_adjustments_target_coins_check'
      AND pg_catalog.pg_get_constraintdef(oid) LIKE '%target_coins%12000%'
  ) THEN RAISE EXCEPTION 'unexpected refund amount constraint'; END IF;
  -- The refund RPC still limits target to the exact signed product's pack.
  -- Widen only the absolute ceiling; preserve all existing data and ACLs.
  ALTER TABLE public.apple_coin_refund_wallet_adjustments
    DROP CONSTRAINT apple_coin_refund_wallet_adjustments_target_coins_check;
  ALTER TABLE public.apple_coin_refund_wallet_adjustments
    ADD CONSTRAINT apple_coin_refund_wallet_adjustments_target_coins_check
    CHECK (target_coins BETWEEN 0 AND 48000);
END;
$candidate$;
COMMIT;
