BEGIN;
DO $test$
DECLARE
  owner_id uuid := '10000000-0000-4000-8000-000000000003';
  other_id uuid := '10000000-0000-4000-8000-000000000004';
  signed_at timestamptz := now();
BEGIN
  INSERT INTO auth.users(id) VALUES(owner_id),(other_id);
  INSERT INTO public.apple_sandbox_coin_credits(transaction_id,user_id) VALUES('701000',owner_id),('701001',owner_id);
  INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(owner_id,100);
  IF public.get_apple_sandbox_coin_balance(owner_id) <> 200
    OR public.record_apple_sandbox_coin_disposition('701000',other_id,signed_at,true)
    OR public.record_apple_sandbox_coin_disposition('701999',owner_id,signed_at,true)
  THEN RAISE EXCEPTION 'sandbox refund owner/transaction mismatch'; END IF;
  IF NOT public.record_apple_sandbox_coin_disposition('701000',owner_id,signed_at,true)
    OR NOT public.record_apple_sandbox_coin_disposition('701000',owner_id,signed_at,true)
  THEN RAISE EXCEPTION 'sandbox refund or duplicate not acknowledged'; END IF;
  IF public.get_apple_sandbox_coin_balance(owner_id) <> 100
    OR (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=owner_id) <> 100
  THEN RAISE EXCEPTION 'sandbox refund did not debit exactly one test credit'; END IF;
  IF NOT public.record_apple_sandbox_coin_disposition('701000',owner_id,signed_at+interval '1 second',false)
    OR NOT public.record_apple_sandbox_coin_disposition('701000',owner_id,signed_at,true)
    OR NOT public.record_apple_sandbox_coin_disposition('701000',owner_id,signed_at+interval '1 second',false)
  THEN RAISE EXCEPTION 'sandbox reversal, duplicate or stale refund not acknowledged'; END IF;
  IF public.get_apple_sandbox_coin_balance(owner_id) <> 200
    OR (SELECT balance FROM public.gacha_coin_wallets WHERE user_id=owner_id) <> 100
  THEN RAISE EXCEPTION 'sandbox reversal or regular-wallet isolation failed'; END IF;
  IF has_function_privilege('authenticated','public.get_apple_sandbox_coin_balance(uuid)','EXECUTE')
    OR has_function_privilege('anon','public.record_apple_sandbox_coin_disposition(text,uuid,timestamptz,boolean)','EXECUTE')
  THEN RAISE EXCEPTION 'sandbox disposition or balance exposed to clients'; END IF;
END;
$test$;
ROLLBACK;
