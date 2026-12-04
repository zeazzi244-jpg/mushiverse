-- Use only against the isolated fixture database.
BEGIN;
CREATE TRIGGER apple_coin_catalog_sale_guard
  BEFORE INSERT OR UPDATE ON public.apple_coin_pack_catalog
  FOR EACH ROW EXECUTE FUNCTION public.guard_apple_coin_catalog_sale();
DO $test$
DECLARE
  owner_id uuid := '10000000-0000-4000-8000-000000000001';
BEGIN
  IF EXISTS (SELECT FROM public.apple_coin_pack_catalog WHERE is_sale_enabled)
  THEN RAISE EXCEPTION 'migration enabled catalog sales'; END IF;

  BEGIN
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled = true;
    RAISE EXCEPTION 'billing gates failed closed';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_release_gate_closed' THEN RAISE; END IF;
  END;

  UPDATE public.billing_settings SET billing_mode='live', checkout_enabled=true, ios_iap_ready=true;
  UPDATE public.apple_iap_verification_gate SET server_jws_verified=true, sandbox_purchase_proven=true;
  BEGIN
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled = true;
    RAISE EXCEPTION 'catalog opened without verified owner proof';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_release_gate_closed' THEN RAISE; END IF;
  END;

  INSERT INTO auth.users(id) VALUES (owner_id);
  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date)
    VALUES ('820000','820000',owner_id,'mushiverse.coins.100','Production',now());
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins)
    VALUES ('820000',owner_id,'mushiverse.coins.100',100);
  INSERT INTO public.apple_coin_owner_pilot(user_id,enabled,expires_at,settled_transaction_id)
    VALUES (owner_id,true,now(),'820000');
  BEGIN
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true;
    RAISE EXCEPTION 'catalog opened while owner pilot was still enabled';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_release_gate_closed' THEN RAISE; END IF;
  END;
  UPDATE public.apple_coin_owner_pilot SET enabled=false;

  BEGIN
    INSERT INTO public.apple_coin_pack_catalog(product_id,coins,is_sale_enabled)
      VALUES ('mushiverse.coins.other',500,true);
    RAISE EXCEPTION 'unknown product accepted';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_product_not_approved' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE public.apple_coin_pack_catalog SET coins=100, is_sale_enabled=true WHERE product_id='mushiverse.coins.300';
    RAISE EXCEPTION 'mismatched coin amount accepted';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_product_not_approved' THEN RAISE; END IF;
  END;

  UPDATE public.apple_iap_events SET revocation_date=now() WHERE transaction_id='820000';
  BEGIN
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true;
    RAISE EXCEPTION 'catalog opened with a refunded owner proof';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_release_gate_closed' THEN RAISE; END IF;
  END;
  UPDATE public.apple_iap_events SET revocation_date=NULL WHERE transaction_id='820000';
  UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true;
  IF (SELECT count(*) FROM public.apple_coin_pack_catalog WHERE is_sale_enabled) <> 7
  THEN RAISE EXCEPTION 'expected seven approved products'; END IF;

  UPDATE public.billing_settings SET checkout_enabled=false;
  UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=false;
END;
$test$;
ROLLBACK;
