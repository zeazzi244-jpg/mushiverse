BEGIN;
CREATE TABLE public.gacha_coin_spends(
  spend_id text PRIMARY KEY, user_id uuid REFERENCES auth.users(id), coins integer NOT NULL
);
DO $test$
DECLARE
  pilot_id uuid := '10000000-0000-4000-8000-000000000008';
  buyer uuid := '10000000-0000-4000-8000-000000000009';
  permit uuid;
  paid_at timestamptz;
  purchased timestamptz := now()-interval '5 minutes';
  revoked timestamptz := now()-interval '4 minutes';
  signed timestamptz := now()-interval '3 minutes';
BEGIN
  INSERT INTO auth.users(id) VALUES(pilot_id),(buyer);
  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date)
  VALUES('882000','882000',pilot_id,'mushiverse.coins.100','Production',purchased),
    ('882001','882001',buyer,'mushiverse.coins.100','Production',purchased);
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins)
  VALUES('882000',pilot_id,'mushiverse.coins.100',100),('882001',buyer,'mushiverse.coins.100',100);
  INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(buyer,75);
  INSERT INTO public.apple_coin_owner_pilot(user_id,expires_at,settled_transaction_id)
  VALUES(pilot_id,now(),'882000');
  UPDATE public.billing_settings SET billing_mode='live',checkout_enabled=true,ios_iap_ready=true WHERE singleton;
  UPDATE public.apple_iap_verification_gate SET server_jws_verified=true,sandbox_purchase_proven=true WHERE singleton;
  UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true;
  permit := public.begin_apple_coin_checkout(buyer,'mushiverse.coins.300');
  IF permit IS NULL OR NOT public.start_apple_coin_checkout(buyer,permit) THEN
    RAISE EXCEPTION 'could not stage the authorized payment';
  END IF;
  SELECT started_at+interval '1 millisecond' INTO paid_at FROM public.apple_coin_checkout_authorizations WHERE token=permit;

  IF NOT public.record_verified_apple_coin_disposition(buyer,'mushiverse.coins.100','882001',purchased,signed,revoked,true)
    THEN RAISE EXCEPTION 'could not record signed incomplete refund'; END IF;
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer)<>75
    OR (public.apple_coin_refund_operational_status()->>'unaccounted_refund_holds')::int<>1
    OR public.spend_gacha_coins_server('hold-test-spend',buyer,50)
    OR public.begin_apple_coin_checkout(buyer,'mushiverse.coins.100') IS NOT NULL
    THEN RAISE EXCEPTION 'refund without amount did not freeze paid usage or changed balance'; END IF;

  IF NOT public.apply_verified_apple_coin_refund(buyer,'mushiverse.coins.100','882001',purchased,signed,revoked,true,100000)
    THEN RAISE EXCEPTION 'verified amount for same signed refund could not be recorded'; END IF;
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer)<>0
    OR (public.apple_coin_refund_operational_status()->>'refund_shortfall_coins')::int<>25
    THEN RAISE EXCEPTION 'verified amount did not debit available funds and preserve shortfall'; END IF;

  PERFORM public.pause_apple_coin_sales();
  PERFORM public.pause_apple_coin_sales();
  IF EXISTS(SELECT FROM public.apple_coin_pack_catalog WHERE is_sale_enabled)
    OR EXISTS(SELECT FROM public.billing_settings WHERE singleton AND ios_iap_ready)
    OR NOT EXISTS(SELECT FROM public.billing_settings WHERE singleton AND billing_mode='live' AND checkout_enabled)
    OR public.begin_apple_coin_checkout(buyer,'mushiverse.coins.100') IS NOT NULL
    THEN RAISE EXCEPTION 'Apple pause leaked into unrelated billing or did not stop Apple'; END IF;
  INSERT INTO public.apple_purchase_claims(transaction_id,original_transaction_id,user_id,product_id,status)
  VALUES('882002','882002',buyer,'mushiverse.coins.300','pending');
  IF NOT public.settle_authorized_apple_coin_checkout(buyer,permit,'mushiverse.coins.300','882002',paid_at)
    THEN RAISE EXCEPTION 'Apple pause blocked recovery of an already authorized payment'; END IF;
  IF public.spend_gacha_coins_server('hold-test-spend',buyer,50) THEN
    RAISE EXCEPTION 'paid balance became usable before refund hold was cleared'; END IF;
  PERFORM public.apply_verified_apple_coin_refund(buyer,'mushiverse.coins.100','882001',purchased,signed+interval '1 second',NULL,false,0);
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer)<>375
    OR (public.apple_coin_refund_operational_status()->>'refund_holds')::int<>0
    OR NOT public.spend_gacha_coins_server('hold-test-spend',buyer,50)
    THEN RAISE EXCEPTION 'reversal failed to restore actual debit and clear usage hold'; END IF;
  IF has_function_privilege('authenticated','public.pause_apple_coin_sales()','EXECUTE')
    OR has_function_privilege('anon','public.apple_coin_refund_operational_status()','EXECUTE')
    OR has_function_privilege('authenticated','public.spend_gacha_coins_server(text,uuid,integer)','EXECUTE')
    THEN RAISE EXCEPTION 'operations or paid spend functions exposed to clients'; END IF;
END;
$test$;
ROLLBACK;
