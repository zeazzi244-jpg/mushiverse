BEGIN;
CREATE TRIGGER apple_large_pack_test_sale_guard
  BEFORE INSERT OR UPDATE ON public.apple_coin_pack_catalog
  FOR EACH ROW EXECUTE FUNCTION public.guard_apple_coin_catalog_sale();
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
  BEGIN
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true WHERE coins=24000;
    RAISE EXCEPTION 'inactive candidate became available';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'apple_iap_product_not_approved' THEN RAISE; END IF;
  END;
  INSERT INTO auth.users(id) VALUES(actor);
  FOR pack IN SELECT unnest(ARRAY[24000,48000]) LOOP
    buyer:=('10000000-0000-4000-8000-'||lpad(pack::text,12,'0'))::uuid;
    permit:=('20000000-0000-4000-8000-'||lpad(pack::text,12,'0'))::uuid;
    sku:='mushiverse.coins.'||pack;
    tx:=(890000+pack)::text;
    INSERT INTO auth.users(id) VALUES(buyer);
    INSERT INTO public.apple_coin_checkout_authorizations(token,user_id,product_id,reserved_at,checkout_until,started_at)
    VALUES(permit,buyer,sku,paid-interval '2 minutes',paid+interval '1 minute',paid-interval '1 minute');
    INSERT INTO public.apple_purchase_claims(transaction_id,original_transaction_id,user_id,product_id,status)
    VALUES(tx,tx,buyer,sku,'pending');

    IF public.settle_authorized_apple_coin_net_checkout(actor,permit,sku,tx,paid,NULL) IS NOT NULL THEN
      RAISE EXCEPTION 'different user could claim candidate purchase';
    END IF;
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

  IF EXISTS (SELECT 1 FROM public.apple_coin_pack_catalog WHERE coins IN (24000,48000) AND is_sale_enabled)
  THEN RAISE EXCEPTION 'candidate enabled'; END IF;
END;
$test$;
ROLLBACK;
