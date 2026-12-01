-- Run only against an isolated test database; all fixtures roll back.
BEGIN;
DO $test$
DECLARE
  v_owner uuid := '10000000-0000-4000-8000-000000000001';
  v_other uuid := '10000000-0000-4000-8000-000000000002';
  v_purchase timestamptz := now() - interval '2 minutes';
  v_expired timestamptz := now() - interval '1 minute';
BEGIN
  INSERT INTO auth.users(id) VALUES (v_owner),(v_other);
  INSERT INTO public.apple_coin_owner_pilot(user_id,enabled,authorized_at,expires_at)
  VALUES(v_owner,true,now()-interval '1 hour',now()+interval '1 minute');

  IF public.reserve_apple_coin_owner_pilot(v_other,'mushiverse.coins.100')
    OR public.reserve_apple_coin_owner_pilot(v_owner,'mushiverse.coins.500')
    OR NOT public.reserve_apple_coin_owner_pilot(v_owner,'mushiverse.coins.100')
    OR public.reserve_apple_coin_owner_pilot(v_owner,'mushiverse.coins.100')
  THEN RAISE EXCEPTION 'owner checkout was not exclusive'; END IF;

  UPDATE public.apple_coin_owner_pilot
  SET checkout_reserved_at=v_purchase-interval '1 second',expires_at=v_expired;

  INSERT INTO public.apple_purchase_claims(user_id,transaction_id,original_transaction_id,product_id,status)
  VALUES (v_owner,'830001','830001','mushiverse.coins.100','pending'),
         (v_owner,'830002','830002','mushiverse.coins.100','pending');

  IF NOT public.record_apple_owner_pilot_refund('830001',v_owner,v_purchase,v_expired)
    OR NOT public.record_apple_owner_pilot_refund('830001',v_owner,v_purchase,v_expired)
  THEN RAISE EXCEPTION 'signed refund was not saved idempotently'; END IF;

  BEGIN
    PERFORM public.settle_verified_apple_owner_pilot('830001','830001',v_owner,'mushiverse.coins.100',v_purchase);
    RAISE EXCEPTION 'refunded purchase was credited';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'owner_pilot_event_conflict' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM public.settle_verified_apple_owner_pilot('830002','830002',v_owner,'mushiverse.coins.100',now());
    RAISE EXCEPTION 'purchase after expiry was credited';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'owner_pilot_not_authorized' THEN RAISE; END IF;
  END;

  IF NOT public.settle_verified_apple_owner_pilot('830002','830002',v_owner,'mushiverse.coins.100',v_purchase)
  THEN RAISE EXCEPTION 'purchase made within authorization window did not settle after expiry'; END IF;
  IF NOT public.settle_verified_apple_owner_pilot('830002','830002',v_owner,'mushiverse.coins.100',v_purchase)
  THEN RAISE EXCEPTION 'settlement replay failed'; END IF;
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=v_owner) IS DISTINCT FROM 100::bigint
    OR (SELECT count(*) FROM public.gacha_coin_purchase_credits WHERE user_id=v_owner) <> 1
  THEN RAISE EXCEPTION 'retry did not preserve a single credit'; END IF;

  IF NOT public.record_apple_owner_pilot_refund('830002',v_owner,v_purchase,v_expired)
  THEN RAISE EXCEPTION 'refund after credit failed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.apple_coin_refund_holds WHERE transaction_id='830002' AND user_id=v_owner)
  THEN RAISE EXCEPTION 'refund after credit did not create a hold'; END IF;
END;
$test$;
ROLLBACK;
