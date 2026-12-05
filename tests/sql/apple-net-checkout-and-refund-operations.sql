BEGIN;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
$$ SELECT current_setting('request.jwt.claims',true)::jsonb $$;

DO $test$
DECLARE
  buyer uuid;
  permit uuid;
  actor uuid := '10000000-0000-4000-8000-000000090000';
  op uuid := '10000000-0000-4000-8000-000000091000';
  pack integer;
  sku text;
  tx text;
  paid timestamptz := now()-interval '10 minutes';
  revoked timestamptz := paid+interval '1 minute';
  signed timestamptz := revoked+interval '1 minute';
  result integer;
BEGIN
  FOR pack IN SELECT unnest(ARRAY[100,300,500,1200,2500,5500,12000]) LOOP
    buyer:=('10000000-0000-4000-8000-'||lpad(pack::text,12,'0'))::uuid;
    permit:=('20000000-0000-4000-8000-'||lpad(pack::text,12,'0'))::uuid;
    sku:='mushiverse.coins.'||pack;
    tx:=(890000+pack)::text;
    INSERT INTO auth.users(id) VALUES(buyer);
    INSERT INTO public.apple_coin_checkout_authorizations(token,user_id,product_id,reserved_at,checkout_until,started_at)
    VALUES(permit,buyer,sku,paid-interval '2 minutes',paid+interval '1 minute',paid-interval '1 minute');
    INSERT INTO public.apple_purchase_claims(transaction_id,original_transaction_id,user_id,product_id,status)
    VALUES(tx,tx,buyer,sku,'pending');

    IF public.settle_authorized_apple_coin_net_checkout(buyer,permit,sku,tx,paid,revoked) IS NOT NULL THEN
      RAISE EXCEPTION 'revoked JWS credited without independent refund evidence';
    END IF;
    PERFORM public.record_verified_apple_coin_disposition(permit,sku,tx,paid,signed,revoked,true);
    IF public.settle_authorized_apple_coin_net_checkout(buyer,permit,sku,tx,paid,NULL) IS NOT NULL THEN
      RAISE EXCEPTION 'unknown amount allowed a grant';
    END IF;
    IF NOT public.apply_verified_apple_coin_refund(permit,sku,tx,paid,signed,revoked,true,100000) THEN
      RAISE EXCEPTION 'full refund did not record';
    END IF;
    IF public.settle_authorized_apple_coin_net_checkout(buyer,permit,sku,tx,paid,NULL) IS NOT NULL THEN
      RAISE EXCEPTION 'fully refunded purchase received credit';
    END IF;
    IF NOT public.apply_verified_apple_coin_refund(permit,sku,tx,paid,signed+interval '1 second',revoked,true,50000) THEN
      RAISE EXCEPTION 'updated prorated disposition did not record';
    END IF;
    IF public.settle_authorized_apple_coin_net_checkout(buyer,permit,sku,tx,paid,revoked+interval '1 second') IS NOT NULL THEN
      RAISE EXCEPTION 'mismatched revoked date received credit';
    END IF;
    IF pack<>100 THEN
      DELETE FROM public.apple_purchase_claims WHERE transaction_id=tx;
      IF NOT public.apply_verified_apple_coin_refund_and_recover_checkout(permit,sku,tx,paid,
          signed+interval '1 second',revoked,true,50000) THEN
        RAISE EXCEPTION 'webhook did not recover the net purchase without the client';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.apple_purchase_claims WHERE transaction_id=tx AND status='verified')
        THEN RAISE EXCEPTION 'webhook did not finalize the net purchase'; END IF;
    END IF;
    result:=public.settle_authorized_apple_coin_net_checkout(buyer,permit,sku,tx,paid,revoked);
    IF result IS DISTINCT FROM pack/2 THEN RAISE EXCEPTION 'net credit incorrect for %',pack; END IF;
    result:=public.settle_authorized_apple_coin_net_checkout(buyer,permit,sku,tx,paid,NULL);
    IF result IS DISTINCT FROM pack/2 OR (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer)<>pack/2
      THEN RAISE EXCEPTION 'net credit replay changed the grant'; END IF;
    PERFORM public.apply_verified_apple_coin_refund(permit,sku,tx,paid,signed+interval '2 seconds',NULL,false,0);
    PERFORM public.apply_verified_apple_coin_refund(permit,sku,tx,paid,signed+interval '2 seconds',NULL,false,0);
    IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer)<>pack
      THEN RAISE EXCEPTION 'reversal did not restore exactly the withheld coins'; END IF;
  END LOOP;

  -- One of those purchasers has a later shortage. Existing paid funds are
  -- recoverable, but no operator entry may waive or over-collect a shortfall.
  SELECT user_id,transaction_id,product_id INTO buyer,tx,sku
  FROM public.gacha_coin_purchase_credits WHERE coins=100 LIMIT 1;
  SELECT token INTO permit FROM public.apple_coin_checkout_authorizations WHERE transaction_id=tx;
  UPDATE public.gacha_coin_wallets SET balance=0 WHERE user_id=buyer;
  PERFORM public.apply_verified_apple_coin_refund(permit,sku,tx,paid,signed+interval '3 seconds',revoked,true,100000);
  INSERT INTO auth.users(id) VALUES(actor);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'aal','aal2')::text,true);
  BEGIN
    PERFORM public.collect_apple_refund_shortfall(op,tx,signed+interval '3 seconds','CASE-100');
    RAISE EXCEPTION 'unlisted operator accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO public.apple_refund_operators VALUES(actor);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'aal','aal1')::text,true);
  BEGIN
    PERFORM public.collect_apple_refund_shortfall(op,tx,signed+interval '3 seconds','CASE-100');
    RAISE EXCEPTION 'operator without MFA accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'aal','aal2')::text,true);
  IF public.collect_apple_refund_shortfall(op,tx,signed+interval '3 seconds','CASE-100') IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'zero paid funds changed a shortfall';
  END IF;
  UPDATE public.gacha_coin_wallets SET balance=120 WHERE user_id=buyer;
  IF public.collect_apple_refund_shortfall(op,tx,signed,'CASE-100') IS NOT NULL THEN
    RAISE EXCEPTION 'stale case collected';
  END IF;
  IF public.collect_apple_refund_shortfall(op,tx,signed+interval '3 seconds','CASE-100') IS DISTINCT FROM 100 THEN
    RAISE EXCEPTION 'operator did not collect exactly the shortage';
  END IF;
  IF public.collect_apple_refund_shortfall(op,tx,signed+interval '3 seconds','CASE-100') IS DISTINCT FROM 100
    OR (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer)<>20
    OR EXISTS (SELECT FROM public.apple_coin_refund_holds WHERE transaction_id=tx)
    OR (SELECT count(*) FROM public.apple_refund_operator_audit WHERE operator_id=actor AND operation_id=op AND collected_coins=100)<>1
  THEN RAISE EXCEPTION 'duplicate changed funds, hold or audit'; END IF;
  PERFORM public.apply_verified_apple_coin_refund(permit,sku,tx,paid,signed+interval '4 seconds',NULL,false,0);
  IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer)<>120 THEN
    RAISE EXCEPTION 'reversal after operator collection restored the wrong balance';
  END IF;
  IF has_function_privilege('anon','public.collect_apple_refund_shortfall(uuid,text,timestamptz,text)','EXECUTE')
    OR has_function_privilege('authenticated','public.settle_authorized_apple_coin_net_checkout(uuid,uuid,text,text,timestamptz,timestamptz)','EXECUTE')
    OR has_table_privilege('authenticated','public.apple_refund_operator_audit','INSERT')
  THEN RAISE EXCEPTION 'unexpected client privileges'; END IF;
END;
$test$;
ROLLBACK;
