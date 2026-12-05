BEGIN;

CREATE TABLE public.apple_owner_pilot_refund_adjustments (
  transaction_id text PRIMARY KEY REFERENCES public.gacha_coin_purchase_credits(transaction_id) ON DELETE CASCADE,
  coins integer NOT NULL CHECK (coins = 100),
  debited_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  restored_at timestamptz
);
ALTER TABLE public.apple_owner_pilot_refund_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_owner_pilot_refund_adjustments FROM PUBLIC, anon, authenticated, service_role;

-- Close a full, independently confirmed refund for the settled owner pilot only.
-- The signed webhook must already have recorded the matching disposition and hold.
CREATE FUNCTION public.reconcile_apple_owner_pilot_refund(p_signed_at timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  pilot public.apple_coin_owner_pilot%ROWTYPE;
  debit public.apple_owner_pilot_refund_adjustments%ROWTYPE;
BEGIN
  SELECT * INTO pilot FROM public.apple_coin_owner_pilot WHERE singleton;
  IF NOT FOUND OR pilot.settled_transaction_id IS NULL OR p_signed_at IS NULL THEN RETURN false; END IF;

  -- Use the same lock order as Apple settlement and the signed refund webhook.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(pilot.user_id::text, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:' || pilot.settled_transaction_id, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:' || pilot.settled_transaction_id, 0));

  IF NOT EXISTS (
    SELECT 1 FROM public.apple_coin_owner_pilot p
    JOIN public.apple_iap_events e ON e.transaction_id=p.settled_transaction_id AND e.user_id=p.user_id
    JOIN public.gacha_coin_purchase_credits c ON c.transaction_id=e.transaction_id AND c.user_id=e.user_id AND c.product_id=e.product_id
    JOIN public.apple_coin_refund_dispositions d ON d.transaction_id=e.transaction_id
    WHERE p.singleton AND NOT p.enabled AND p.user_id=pilot.user_id
      AND p.settled_transaction_id=pilot.settled_transaction_id
      AND e.original_transaction_id=e.transaction_id AND e.environment='Production'
      AND e.verified_at IS NOT NULL AND e.product_id='mushiverse.coins.100' AND c.coins=100
      AND e.revocation_date BETWEEN e.purchase_date AND d.notification_signed_at
      AND d.refunded AND d.notification_signed_at=p_signed_at
  ) THEN RETURN false; END IF;

  SELECT * INTO debit FROM public.apple_owner_pilot_refund_adjustments
  WHERE transaction_id=pilot.settled_transaction_id;
  IF FOUND THEN RETURN debit.restored_at IS NULL; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.apple_coin_refund_holds h
    JOIN public.apple_iap_events e USING(transaction_id,user_id,revocation_date)
    WHERE h.transaction_id=pilot.settled_transaction_id AND h.user_id=pilot.user_id
  ) THEN RETURN false; END IF;

  IF EXISTS (SELECT 1 FROM public.gacha_coin_purchase_credits
    WHERE user_id=pilot.user_id AND transaction_id<>pilot.settled_transaction_id)
  THEN RETURN false; END IF;

  -- Reconcile only the untouched pilot wallet. Other balances or spending
  -- require a separate reconciliation policy.
  UPDATE public.gacha_coin_wallets SET balance=balance-100
  WHERE user_id=pilot.user_id AND balance=100;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO public.apple_owner_pilot_refund_adjustments(transaction_id,coins)
  VALUES(pilot.settled_transaction_id,100);
  DELETE FROM public.apple_coin_refund_holds
  WHERE transaction_id=pilot.settled_transaction_id AND user_id=pilot.user_id;
  RETURN true;
END;
$function$;

CREATE FUNCTION public.restore_reversed_apple_owner_pilot_refund()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  credit_user uuid;
  debit_coins integer;
BEGIN
  UPDATE public.apple_owner_pilot_refund_adjustments SET restored_at=pg_catalog.now()
  WHERE transaction_id=NEW.transaction_id AND restored_at IS NULL
  RETURNING coins INTO debit_coins;
  IF NOT FOUND THEN RETURN NEW; END IF;

  SELECT user_id INTO STRICT credit_user FROM public.gacha_coin_purchase_credits
  WHERE transaction_id=NEW.transaction_id;
  UPDATE public.gacha_coin_wallets SET balance=balance+debit_coins WHERE user_id=credit_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'apple_refund_reversal_wallet_missing'; END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER restore_reversed_apple_owner_pilot_refund
AFTER UPDATE ON public.apple_coin_refund_dispositions
FOR EACH ROW WHEN (OLD.refunded AND NOT NEW.refunded AND NEW.notification_signed_at > OLD.notification_signed_at)
EXECUTE FUNCTION public.restore_reversed_apple_owner_pilot_refund();

REVOKE ALL ON FUNCTION public.reconcile_apple_owner_pilot_refund(timestamptz),
  public.restore_reversed_apple_owner_pilot_refund() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_apple_owner_pilot_refund(timestamptz) TO service_role;

COMMIT;
