-- Execute only against an isolated test database with the billing schema.
BEGIN;
DO $test$
DECLARE
  owner_id uuid := '10000000-0000-4000-8000-000000000001';
  buyer_id uuid := '10000000-0000-4000-8000-000000000002';
  other_id uuid := '10000000-0000-4000-8000-000000000003';
  permit uuid;
  sku text;
  tx text;
  paid_at timestamptz;
  refund_at timestamptz;
  reversed_at timestamptz;
  denomination int;
  expected_balance bigint := 0;
BEGIN
  INSERT INTO auth.users(id) VALUES(owner_id),(buyer_id),(other_id);
  UPDATE public.billing_settings SET billing_mode='live',checkout_enabled=true,ios_iap_ready=true WHERE singleton;
  UPDATE public.apple_iap_verification_gate SET server_jws_verified=true,sandbox_purchase_proven=true WHERE singleton;
  UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true;
  IF public.begin_apple_coin_checkout(buyer_id,'mushiverse.coins.100') IS NOT NULL
  THEN RAISE EXCEPTION 'general sale allowed before verified owner pilot'; END IF;
  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date,verified_at)
  VALUES('820000','820000',owner_id,'mushiverse.coins.100','Production',now()-interval '3 minutes',now());
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins,verified_at)
  VALUES('820000',owner_id,'mushiverse.coins.100',100,now());
  INSERT INTO public.apple_coin_owner_pilot(user_id,enabled,expires_at,settled_transaction_id)
  VALUES(owner_id,false,now(), '820000');

  FOREACH denomination IN ARRAY ARRAY[100,300,500,1200,2500,5500,12000] LOOP
    sku:='mushiverse.coins.'||denomination;
    tx:=(900000+denomination)::text;
    permit:=public.begin_apple_coin_checkout(buyer_id,sku);
    IF permit IS NULL THEN RAISE EXCEPTION 'missing general authorization %',sku; END IF;
    IF public.begin_apple_coin_checkout(buyer_id,sku) IS NOT NULL
    THEN RAISE EXCEPTION 'two active permits for one account'; END IF;
    IF public.cancel_apple_coin_checkout(other_id,permit)
    THEN RAISE EXCEPTION 'non-owner cancelled purchase'; END IF;
    IF NOT public.start_apple_coin_checkout(buyer_id,permit)
    THEN RAISE EXCEPTION 'could not activate reserved checkout'; END IF;
    IF public.start_apple_coin_checkout(buyer_id,permit)
    THEN RAISE EXCEPTION 'could activate the same checkout twice'; END IF;
    UPDATE public.apple_coin_checkout_authorizations SET reserved_at=reserved_at-interval '2 hours',
      checkout_until=checkout_until-interval '2 hours' WHERE token=permit;
    IF public.begin_apple_coin_checkout(buyer_id,sku) IS NOT NULL
    THEN RAISE EXCEPTION 'pending StoreKit payment did not hold the checkout slot'; END IF;
    SELECT started_at+interval '1 millisecond' INTO paid_at FROM public.apple_coin_checkout_authorizations WHERE token=permit;
    refund_at:=paid_at+interval '1 second';
    reversed_at:=refund_at+interval '1 second';
    IF public.record_verified_apple_coin_disposition(permit,'mushiverse.coins.999999',tx,paid_at,refund_at,refund_at,true)
    THEN RAISE EXCEPTION 'unknown product refund recorded'; END IF;

    -- Pause new checkout while this signed, previously authorized payment is pending.
    UPDATE public.billing_settings SET checkout_enabled=false WHERE singleton;
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=false WHERE product_id=sku;
    IF public.begin_apple_coin_checkout(other_id,sku) IS NOT NULL
    THEN RAISE EXCEPTION 'new authorization during pause'; END IF;
    INSERT INTO public.apple_purchase_claims(transaction_id,original_transaction_id,user_id,product_id,status)
    VALUES(tx,tx,buyer_id,sku,'pending');
    IF NOT public.record_verified_apple_coin_disposition(permit,sku,tx,paid_at,refund_at,refund_at,true)
    THEN RAISE EXCEPTION 'refund before credit was not recorded'; END IF;
    IF public.settle_authorized_apple_coin_checkout(buyer_id,permit,sku,tx,paid_at)
    THEN RAISE EXCEPTION 'refunded payment credited'; END IF;
    IF NOT public.record_verified_apple_coin_disposition(permit,sku,tx,paid_at,reversed_at,NULL,false)
    THEN RAISE EXCEPTION 'refund reversal rejected'; END IF;
    IF NOT public.record_verified_apple_coin_disposition(permit,sku,tx,paid_at,refund_at,refund_at,true)
    THEN RAISE EXCEPTION 'stale refund replay not acknowledged'; END IF;
    IF public.settle_authorized_apple_coin_checkout(other_id,permit,sku,tx,paid_at)
    THEN RAISE EXCEPTION 'foreign user recovered transaction'; END IF;
    IF NOT public.settle_authorized_apple_coin_checkout(buyer_id,permit,sku,tx,paid_at)
    THEN RAISE EXCEPTION 'paid transaction did not recover after pause'; END IF;
    IF NOT public.settle_authorized_apple_coin_checkout(buyer_id,permit,sku,tx,paid_at)
    THEN RAISE EXCEPTION 'verified settlement replay failed'; END IF;
    expected_balance:=expected_balance+denomination;
    IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer_id) IS DISTINCT FROM expected_balance
    THEN RAISE EXCEPTION 'wrong balance after settlement replay'; END IF;

    -- The existing paid-draw hold is removed once, and only for this transaction.
    IF NOT public.record_verified_apple_coin_disposition(permit,sku,tx,paid_at,reversed_at+interval '1 second',refund_at,true)
    THEN RAISE EXCEPTION 'refund after credit failed'; END IF;
    IF NOT EXISTS(SELECT FROM public.apple_coin_refund_holds WHERE transaction_id=tx AND user_id=buyer_id)
    THEN RAISE EXCEPTION 'post-credit refund hold missing'; END IF;
    IF NOT public.record_verified_apple_coin_disposition(permit,sku,tx,paid_at,reversed_at+interval '2 seconds',NULL,false)
    THEN RAISE EXCEPTION 'post-credit reversal failed'; END IF;
    IF NOT public.record_verified_apple_coin_disposition(permit,sku,tx,paid_at,reversed_at+interval '2 seconds',NULL,false)
    THEN RAISE EXCEPTION 'reversal replay failed'; END IF;
    IF EXISTS(SELECT FROM public.apple_coin_refund_holds WHERE transaction_id=tx)
      OR (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer_id) IS DISTINCT FROM expected_balance
    THEN RAISE EXCEPTION 'reversal did not clear exact hold without duplicating credit'; END IF;

    UPDATE public.billing_settings SET checkout_enabled=true WHERE singleton;
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true WHERE product_id=sku;
  END LOOP;

  permit:=public.begin_apple_coin_checkout(buyer_id,'mushiverse.coins.100');
  IF NOT public.cancel_apple_coin_checkout(buyer_id,permit)
  THEN RAISE EXCEPTION 'explicit cancellation did not release checkout slot'; END IF;
  IF public.begin_apple_coin_checkout(buyer_id,'mushiverse.coins.100') IS NULL
  THEN RAISE EXCEPTION 'checkout not reusable after cancellation'; END IF;
  IF has_function_privilege('authenticated','public.settle_authorized_apple_coin_checkout(uuid,uuid,text,text,timestamptz)','EXECUTE')
    OR has_function_privilege('anon','public.record_verified_apple_coin_disposition(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean)','EXECUTE')
    OR has_table_privilege('authenticated','public.apple_coin_checkout_authorizations','SELECT')
  THEN RAISE EXCEPTION 'checkout secret or mutation exposed to clients'; END IF;
END;
$test$;
ROLLBACK;
