BEGIN;
CREATE TRIGGER test_apple_coin_catalog_sale BEFORE INSERT OR UPDATE ON public.apple_coin_pack_catalog
FOR EACH ROW EXECUTE FUNCTION public.guard_apple_coin_catalog_sale();
DO $test$
DECLARE
  owner_id uuid := '10000000-0000-4000-8000-000000000007';
  signed_at timestamptz := now()-interval '10 seconds';
  purchased_at timestamptz := signed_at-interval '1 minute';
  revoked_at timestamptz := signed_at-interval '1 second';
BEGIN
  INSERT INTO auth.users(id) VALUES(owner_id);
  INSERT INTO public.apple_coin_owner_pilot(user_id,expires_at,authorized_at,checkout_reserved_at,settled_transaction_id)
  VALUES(owner_id,purchased_at+interval '1 minute',purchased_at,purchased_at,'881000');
  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date)
  VALUES('881000','881000',owner_id,'mushiverse.coins.100','Production',purchased_at);
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins)
  VALUES('881000',owner_id,'mushiverse.coins.100',100);
  INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(owner_id,100);
  PERFORM public.record_verified_apple_coin_disposition(owner_id,'mushiverse.coins.100','881000',purchased_at,signed_at,revoked_at,true);
  IF public.has_verified_apple_coin_owner_checkout_proof() THEN RAISE EXCEPTION 'unreconciled refund counted as pilot proof'; END IF;
  PERFORM public.reconcile_apple_owner_pilot_refund(signed_at);
  IF NOT public.has_verified_apple_coin_owner_checkout_proof() THEN RAISE EXCEPTION 'reconciled signed proof unavailable'; END IF;
  IF cardinality(public.list_apple_coin_checkout_products(owner_id)) <> 0 THEN RAISE EXCEPTION 'pilot proof opened sales'; END IF;
  BEGIN
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true;
    RAISE EXCEPTION 'can enable packs without billing flags';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_release_gate_closed' THEN RAISE; END IF;
  END;
  UPDATE public.billing_settings SET billing_mode='live',checkout_enabled=true,ios_iap_ready=true WHERE singleton;
  UPDATE public.apple_iap_verification_gate SET server_jws_verified=true,sandbox_purchase_proven=true WHERE singleton;
  UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true;
  IF cardinality(public.list_apple_coin_checkout_products(owner_id)) <> 7 THEN
    RAISE EXCEPTION 'reconciled pilot did not satisfy proof with separate release gates enabled';
  END IF;
  -- A later verified refund can place a hold. It must block a new checkout,
  -- while the existing purchase proof and catalog gates remain valid.
  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date)
    VALUES('881001','881001',owner_id,'mushiverse.coins.300','Production',purchased_at);
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins)
    VALUES('881001',owner_id,'mushiverse.coins.300',300);
  PERFORM public.apply_verified_apple_coin_refund(owner_id,'mushiverse.coins.300','881001',purchased_at,signed_at,revoked_at,true,100000);
  IF cardinality(public.list_apple_coin_checkout_products(owner_id)) <> 0
    OR public.begin_apple_coin_checkout(owner_id,'mushiverse.coins.100') IS NOT NULL
  THEN RAISE EXCEPTION 'new Apple checkout allowed during an unresolved refund'; END IF;
  PERFORM public.apply_verified_apple_coin_refund(owner_id,'mushiverse.coins.300','881001',purchased_at,signed_at+interval '1 second',NULL,false,0);
  IF cardinality(public.list_apple_coin_checkout_products(owner_id)) <> 7
  THEN RAISE EXCEPTION 'cleared refund hold did not restore checkout eligibility'; END IF;
END;
$test$;
ROLLBACK;
