BEGIN;
DO $test$
DECLARE
  buyer uuid;
  sku text;
  tx text;
  pack integer;
  held integer;
  before_balance bigint;
  date_purchased timestamptz := now()-interval '5 minutes';
  signed_at timestamptz := now()-interval '2 minutes';
  revoked_at timestamptz := now()-interval '3 minutes';
BEGIN
  FOR pack IN SELECT unnest(ARRAY[100,300,500,1200,2500,5500,12000]) LOOP
    buyer := ('10000000-0000-4000-8000-'||lpad(pack::text,12,'0'))::uuid;
    sku := 'mushiverse.coins.'||pack;
    tx := (850000+pack)::text;
    before_balance := CASE pack WHEN 100 THEN 0 WHEN 300 THEN 40 ELSE pack END;
    INSERT INTO auth.users(id) VALUES(buyer);
    INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date)
    VALUES(tx,tx,buyer,sku,'Production',date_purchased);
    INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins) VALUES(tx,buyer,sku,pack);
    INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(buyer,before_balance);
    INSERT INTO public.apple_sandbox_coin_credits(transaction_id,user_id) VALUES((860000+pack)::text,buyer);

    IF NOT public.apply_verified_apple_coin_refund(buyer,sku,tx,date_purchased,signed_at,revoked_at,true,100000) THEN
      RAISE EXCEPTION 'full refund failed for %', pack;
    END IF;
    PERFORM public.apply_verified_apple_coin_refund(buyer,sku,tx,date_purchased,signed_at,revoked_at,true,100000);
    SELECT count(*) INTO held FROM public.apple_coin_refund_holds WHERE transaction_id=tx;
    IF held <> (CASE WHEN before_balance<pack THEN 1 ELSE 0 END)
      OR (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer) <> 0
      OR NOT EXISTS (SELECT FROM public.apple_coin_refund_wallet_adjustments
        WHERE transaction_id=tx AND target_coins=pack AND debited_coins=before_balance)
    THEN RAISE EXCEPTION 'incorrect debit or hold for %',pack; END IF;

    PERFORM public.apply_verified_apple_coin_refund(buyer,sku,tx,date_purchased,signed_at-interval '1 second',NULL,false,0);
    IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer) <> 0 THEN
      RAISE EXCEPTION 'stale reversal restored %',pack;
    END IF;
    PERFORM public.apply_verified_apple_coin_refund(buyer,sku,tx,date_purchased,signed_at+interval '1 second',NULL,false,0);
    PERFORM public.apply_verified_apple_coin_refund(buyer,sku,tx,date_purchased,signed_at+interval '1 second',NULL,false,0);
    IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer) <> before_balance
      OR EXISTS (SELECT FROM public.apple_coin_refund_holds WHERE transaction_id=tx)
    THEN RAISE EXCEPTION 'duplicate or inaccurate reversal for %',pack; END IF;

    PERFORM public.apply_verified_apple_coin_refund(buyer,sku,tx,date_purchased,signed_at+interval '2 seconds',revoked_at,true,67932);
    IF (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=buyer) <> greatest(0,before_balance-(pack::bigint*67932/100000)) THEN
      RAISE EXCEPTION 'incorrect prorated debit for %',pack;
    END IF;
    PERFORM public.apply_verified_apple_sandbox_coin_refund((860000+pack)::text,buyer,signed_at,true,67932);
    IF public.get_apple_sandbox_coin_balance(buyer) <> 33 THEN
      RAISE EXCEPTION 'Sandbox proportional refund or isolation failed';
    END IF;
    PERFORM public.apply_verified_apple_sandbox_coin_refund((860000+pack)::text,buyer,signed_at+interval '1 second',false,0);
    PERFORM public.apply_verified_apple_sandbox_coin_refund((860000+pack)::text,buyer,signed_at,true,67932);
    IF public.get_apple_sandbox_coin_balance(buyer) <> 100 THEN
      RAISE EXCEPTION 'Sandbox reversal ordering failed';
    END IF;
  END LOOP;
  IF has_function_privilege('authenticated','public.apply_verified_apple_coin_refund(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean,integer)','EXECUTE')
    OR has_function_privilege('anon','public.apply_verified_apple_sandbox_coin_refund(text,uuid,timestamptz,boolean,integer)','EXECUTE')
  THEN RAISE EXCEPTION 'refund processing exposed to app clients'; END IF;
END;
$test$;
ROLLBACK;
