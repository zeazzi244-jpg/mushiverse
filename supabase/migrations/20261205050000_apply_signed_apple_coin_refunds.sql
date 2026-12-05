BEGIN;

CREATE TABLE public.apple_coin_refund_wallet_adjustments (
  transaction_id text PRIMARY KEY REFERENCES public.apple_iap_events(transaction_id) ON DELETE CASCADE,
  notification_signed_at timestamptz NOT NULL,
  target_coins integer NOT NULL CHECK (target_coins BETWEEN 0 AND 12000),
  debited_coins integer NOT NULL CHECK (debited_coins BETWEEN 0 AND target_coins)
);
ALTER TABLE public.apple_coin_refund_wallet_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_coin_refund_wallet_adjustments FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.apply_verified_apple_coin_refund(
  p_token uuid, p_product_id text, p_transaction_id text, p_purchase_date timestamptz,
  p_signed_at timestamptz, p_revocation_date timestamptz, p_refunded boolean, p_percentage integer
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  buyer uuid;
  pack_coins integer;
  target integer;
  prior_debit integer := 0;
  next_debit integer;
  wallet_balance bigint;
  previous_state public.apple_coin_refund_dispositions%ROWTYPE;
  adjustment public.apple_coin_refund_wallet_adjustments%ROWTYPE;
  pilot_debit integer;
BEGIN
  IF p_token IS NULL OR p_transaction_id IS NULL OR p_transaction_id !~ '^[0-9]{6,30}$'
    OR p_signed_at IS NULL OR p_refunded IS NULL OR p_percentage IS NULL
    OR p_percentage NOT BETWEEN 0 AND 100000 OR (NOT p_refunded AND p_percentage <> 0)
  THEN RETURN false; END IF;

  SELECT coins INTO pack_coins FROM public.apple_coin_pack_catalog
  WHERE product_id=p_product_id AND coins IN (100,300,500,1200,2500,5500,12000)
    AND product_id='mushiverse.coins.'||coins::text;
  IF NOT FOUND THEN RETURN false; END IF;
  target := (pack_coins::bigint * p_percentage / 100000)::integer;

  SELECT user_id INTO buyer FROM public.apple_coin_checkout_authorizations WHERE token=p_token;
  buyer := coalesce(buyer,p_token);
  -- Match the order used by checkout, credits and paid draws.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(buyer::text,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:'||p_transaction_id,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:'||p_transaction_id,0));

  SELECT * INTO previous_state FROM public.apple_coin_refund_dispositions WHERE transaction_id=p_transaction_id;
  SELECT * INTO adjustment FROM public.apple_coin_refund_wallet_adjustments WHERE transaction_id=p_transaction_id;
  SELECT coins INTO pilot_debit FROM public.apple_owner_pilot_refund_adjustments
  WHERE transaction_id=p_transaction_id AND restored_at IS NULL;

  IF NOT public.record_verified_apple_coin_disposition(p_token,p_product_id,p_transaction_id,
      p_purchase_date,p_signed_at,p_revocation_date,p_refunded) THEN RETURN false; END IF;

  -- Account only for the current signed disposition. The previous migration
  -- restores its own pilot debit when the disposition changes to a reversal.
  IF NOT EXISTS (SELECT 1 FROM public.apple_coin_refund_dispositions
    WHERE transaction_id=p_transaction_id AND notification_signed_at=p_signed_at AND refunded=p_refunded)
  THEN RETURN true; END IF;
  IF pilot_debit IS NOT NULL THEN
    IF p_refunded AND target <> pilot_debit THEN RAISE EXCEPTION 'apple_pilot_refund_adjustment_conflict'; END IF;
    IF p_refunded THEN
      DELETE FROM public.apple_coin_refund_holds WHERE transaction_id=p_transaction_id AND user_id=buyer;
    END IF;
    RETURN true;
  END IF;
  IF adjustment.notification_signed_at=p_signed_at AND previous_state.refunded=p_refunded THEN
    IF adjustment.target_coins<>target THEN RAISE EXCEPTION 'apple_refund_percentage_conflict'; END IF;
    RETURN true;
  END IF;
  prior_debit := coalesce(adjustment.debited_coins,0);
  next_debit := least(prior_debit,target);

  IF EXISTS (SELECT 1 FROM public.gacha_coin_purchase_credits
    WHERE transaction_id=p_transaction_id AND user_id=buyer AND coins=pack_coins) THEN
    SELECT balance INTO wallet_balance FROM public.gacha_coin_wallets WHERE user_id=buyer FOR UPDATE;
    IF NOT FOUND AND prior_debit>0 THEN RAISE EXCEPTION 'apple_refund_wallet_missing'; END IF;
    IF target>coalesce(adjustment.target_coins,0) THEN
      next_debit := prior_debit + least(target-coalesce(adjustment.target_coins,0),coalesce(wallet_balance,0));
    END IF;
    IF next_debit<>prior_debit THEN
      UPDATE public.gacha_coin_wallets SET balance=balance+prior_debit-next_debit WHERE user_id=buyer;
      IF NOT FOUND THEN RAISE EXCEPTION 'apple_refund_wallet_missing'; END IF;
    END IF;
  END IF;

  INSERT INTO public.apple_coin_refund_wallet_adjustments VALUES(p_transaction_id,p_signed_at,target,next_debit)
  ON CONFLICT(transaction_id) DO UPDATE SET notification_signed_at=EXCLUDED.notification_signed_at,
    target_coins=EXCLUDED.target_coins, debited_coins=EXCLUDED.debited_coins;
  -- A shortage remains on the paid account for reconciliation. Never touch
  -- free coins, login bonuses, or cards derived from past draws.
  IF next_debit=target THEN
    DELETE FROM public.apple_coin_refund_holds WHERE transaction_id=p_transaction_id AND user_id=buyer;
  END IF;
  RETURN true;
END;
$function$;

ALTER TABLE public.apple_sandbox_coin_dispositions ADD COLUMN refunded_coins integer CHECK (refunded_coins BETWEEN 0 AND 100);

CREATE FUNCTION public.apply_verified_apple_sandbox_coin_refund(
  p_transaction_id text,p_user_id uuid,p_signed_at timestamptz,p_refunded boolean,p_percentage integer
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE target integer;
BEGIN
  IF p_refunded IS NULL OR p_percentage IS NULL OR p_percentage NOT BETWEEN 0 AND 100000
    OR (NOT p_refunded AND p_percentage<>0) THEN RETURN false; END IF;
  target := p_percentage/1000;
  IF NOT public.record_apple_sandbox_coin_disposition(p_transaction_id,p_user_id,p_signed_at,p_refunded)
  THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.apple_sandbox_coin_dispositions
    WHERE transaction_id=p_transaction_id AND notification_signed_at=p_signed_at AND refunded=p_refunded
      AND refunded_coins IS NOT NULL AND refunded_coins<>target
  ) THEN RAISE EXCEPTION 'apple_sandbox_refund_percentage_conflict'; END IF;
  UPDATE public.apple_sandbox_coin_dispositions SET refunded_coins=target
  WHERE transaction_id=p_transaction_id AND notification_signed_at=p_signed_at AND refunded=p_refunded;
  RETURN true;
END;
$function$;

-- Ensure a newer disposition never inherits the previously verified percentage.
CREATE OR REPLACE FUNCTION public.record_apple_sandbox_coin_disposition(
  p_transaction_id text, p_user_id uuid, p_signed_at timestamptz, p_refunded boolean
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF p_signed_at IS NULL OR p_refunded IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM public.apple_sandbox_coin_credits
  WHERE transaction_id=p_transaction_id AND user_id=p_user_id AND coins=100 FOR KEY SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.apple_sandbox_coin_dispositions(transaction_id,notification_signed_at,refunded)
  VALUES(p_transaction_id,p_signed_at,p_refunded)
  ON CONFLICT(transaction_id) DO UPDATE SET notification_signed_at=EXCLUDED.notification_signed_at,
    refunded=EXCLUDED.refunded,refunded_coins=NULL
  WHERE public.apple_sandbox_coin_dispositions.notification_signed_at < EXCLUDED.notification_signed_at
    OR (public.apple_sandbox_coin_dispositions.notification_signed_at=EXCLUDED.notification_signed_at
        AND EXCLUDED.refunded AND NOT public.apple_sandbox_coin_dispositions.refunded);
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_apple_sandbox_coin_balance(p_user_id uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT coalesce(sum(c.coins - CASE WHEN d.refunded THEN coalesce(d.refunded_coins,c.coins) ELSE 0 END),0)
  FROM public.apple_sandbox_coin_credits c
  LEFT JOIN public.apple_sandbox_coin_dispositions d USING(transaction_id)
  WHERE c.user_id=p_user_id;
$function$;

REVOKE ALL ON FUNCTION public.apply_verified_apple_coin_refund(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean,integer),
  public.apply_verified_apple_sandbox_coin_refund(text,uuid,timestamptz,boolean,integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verified_apple_coin_refund(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean,integer),
  public.apply_verified_apple_sandbox_coin_refund(text,uuid,timestamptz,boolean,integer) TO service_role;
COMMIT;
