BEGIN;
DO $test$
DECLARE
  owner_id uuid := '10000000-0000-4000-8000-000000000005';
  signed_at timestamptz := now()-interval '10 seconds';
  purchased_at timestamptz := signed_at-interval '1 minute';
  revoked_at timestamptz := signed_at-interval '1 second';
BEGIN
  INSERT INTO auth.users(id) VALUES(owner_id);
  INSERT INTO public.apple_coin_owner_pilot(user_id,expires_at,authorized_at,checkout_reserved_at,settled_transaction_id)
  VALUES(owner_id,purchased_at+interval '1 minute',purchased_at,purchased_at,'801000');
  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date)
  VALUES('801000','801000',owner_id,'mushiverse.coins.100','Production',purchased_at);
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins)
  VALUES('801000',owner_id,'mushiverse.coins.100',100);
  INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(owner_id,100);
  INSERT INTO public.apple_sandbox_coin_credits(transaction_id,user_id) VALUES('801001',owner_id);

  IF public.reconcile_apple_owner_pilot_refund(signed_at) THEN
    RAISE EXCEPTION 'refund without established evidence accepted';
  END IF;
  IF NOT public.record_verified_apple_coin_disposition(owner_id,'mushiverse.coins.100','801000',purchased_at,signed_at,revoked_at,true) THEN
    RAISE EXCEPTION 'verified refund fixture did not apply';
  END IF;
  IF public.reconcile_apple_owner_pilot_refund(signed_at-interval '1 millisecond') THEN
    RAISE EXCEPTION 'wrong signed timestamp accepted';
  END IF;
  UPDATE public.gacha_coin_wallets SET balance=99 WHERE user_id=owner_id;
  IF public.reconcile_apple_owner_pilot_refund(signed_at) THEN
    RAISE EXCEPTION 'partly spent wallet accepted';
  END IF;
  UPDATE public.gacha_coin_wallets SET balance=100 WHERE user_id=owner_id;
  IF NOT public.reconcile_apple_owner_pilot_refund(signed_at) THEN
    RAISE EXCEPTION 'matched owner pilot refund was not applied';
  END IF;
  IF NOT public.reconcile_apple_owner_pilot_refund(signed_at) THEN
    RAISE EXCEPTION 'duplicate reconciliation was not acknowledged';
  END IF;
  IF NOT public.record_verified_apple_coin_disposition(owner_id,'mushiverse.coins.100','801000',purchased_at,signed_at,revoked_at,true) THEN
    RAISE EXCEPTION 'duplicate signed refund was not acknowledged';
  END IF;
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=owner_id) <> 0
    OR (SELECT count(*) FROM public.apple_owner_pilot_refund_adjustments WHERE transaction_id='801000') <> 1
    OR EXISTS (SELECT 1 FROM public.apple_coin_refund_holds WHERE transaction_id='801000')
  THEN RAISE EXCEPTION 'wallet was not debited exactly once'; END IF;
  PERFORM public.record_verified_apple_coin_disposition(owner_id,'mushiverse.coins.100','801000',purchased_at,signed_at-interval '1 second',null,false);
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=owner_id) <> 0 THEN
    RAISE EXCEPTION 'stale reversal restored the debit';
  END IF;
  PERFORM public.record_verified_apple_coin_disposition(owner_id,'mushiverse.coins.100','801000',purchased_at,signed_at+interval '1 second',null,false);
  PERFORM public.record_verified_apple_coin_disposition(owner_id,'mushiverse.coins.100','801000',purchased_at,signed_at+interval '1 second',null,false);
  PERFORM public.record_verified_apple_coin_disposition(owner_id,'mushiverse.coins.100','801000',purchased_at,signed_at,revoked_at,true);
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=owner_id) <> 100
    OR NOT EXISTS (SELECT 1 FROM public.apple_owner_pilot_refund_adjustments WHERE transaction_id='801000' AND restored_at IS NOT NULL)
    OR public.get_apple_sandbox_coin_balance(owner_id) <> 100
    OR has_function_privilege('authenticated','public.reconcile_apple_owner_pilot_refund(timestamptz)','EXECUTE')
  THEN RAISE EXCEPTION 'reversal, isolated balances or permissions failed'; END IF;
END;
$test$;
ROLLBACK;
