BEGIN;

ALTER TABLE public.gacha_coin_purchase_credits ADD COLUMN initial_granted_coins integer
  CHECK (initial_granted_coins BETWEEN 1 AND coins);

CREATE OR REPLACE FUNCTION public.assert_verified_apple_coin_credit()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE matched boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.apple_iap_events e
    JOIN public.apple_coin_pack_catalog p ON p.product_id=e.product_id
    WHERE e.transaction_id=NEW.transaction_id
      AND e.user_id=NEW.user_id
      AND e.product_id=NEW.product_id
      AND e.verified_at IS NOT NULL
      AND p.coins=NEW.coins
      AND (
        (e.revocation_date IS NULL AND NEW.initial_granted_coins IS NULL)
        OR (
          NEW.initial_granted_coins IS NOT NULL AND e.environment='Production'
          AND e.original_transaction_id=e.transaction_id
          AND EXISTS (
            SELECT 1 FROM public.apple_coin_refund_wallet_adjustments a
            JOIN public.apple_coin_refund_dispositions d USING(transaction_id,notification_signed_at)
            WHERE a.transaction_id=e.transaction_id AND d.refunded
              AND e.revocation_date BETWEEN e.purchase_date AND d.notification_signed_at
              AND a.debited_coins=0 AND NEW.initial_granted_coins=p.coins-a.target_coins
          )
          AND EXISTS (
            SELECT 1 FROM public.apple_coin_checkout_authorizations a
            WHERE a.transaction_id=e.transaction_id AND a.user_id=e.user_id
              AND a.product_id=e.product_id AND a.started_at<=e.purchase_date
          )
        )
      )
  ) INTO matched;
  IF NOT matched THEN
    RAISE EXCEPTION 'apple_coin_credit_requires_verified_transaction' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$function$
;

-- The service has independently verified the purchase JWS. The database still
-- requires an applied, signed, proportional refund disposition for net credit.
CREATE FUNCTION public.settle_authorized_apple_coin_net_checkout(
  p_user_id uuid, p_token uuid, p_product_id text, p_transaction_id text,
  p_purchase_date timestamptz, p_signed_revocation_date timestamptz
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  pack integer;
  granted integer;
  event public.apple_iap_events%ROWTYPE;
  adjustment public.apple_coin_refund_wallet_adjustments%ROWTYPE;
BEGIN
  IF p_user_id IS NULL OR p_token IS NULL OR p_transaction_id IS NULL
     OR p_transaction_id !~ '^[0-9]{6,30}$' OR p_purchase_date IS NULL
     OR p_purchase_date > pg_catalog.now()+interval '5 minutes' THEN RETURN NULL; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:'||p_transaction_id,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:'||p_transaction_id,0));

  SELECT coins INTO pack FROM public.apple_coin_pack_catalog
  WHERE product_id=p_product_id AND product_id='mushiverse.coins.'||coins::text
    AND coins IN (100,300,500,1200,2500,5500,12000);
  IF NOT FOUND THEN RETURN NULL; END IF;

  PERFORM 1 FROM public.apple_coin_checkout_authorizations
  WHERE token=p_token AND user_id=p_user_id AND product_id=p_product_id
    AND started_at<=p_purchase_date AND (transaction_id IS NULL OR transaction_id=p_transaction_id)
  FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  PERFORM 1 FROM public.apple_purchase_claims
  WHERE transaction_id=p_transaction_id AND user_id=p_user_id AND product_id=p_product_id
    AND original_transaction_id=p_transaction_id AND status IN ('pending','verified')
    AND (environment IS NULL OR environment='Production')
  FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO event FROM public.apple_iap_events WHERE transaction_id=p_transaction_id FOR UPDATE;
  IF FOUND AND (event.user_id IS DISTINCT FROM p_user_id OR event.product_id IS DISTINCT FROM p_product_id
    OR event.environment IS DISTINCT FROM 'Production' OR event.original_transaction_id IS DISTINCT FROM p_transaction_id
    OR event.purchase_date IS DISTINCT FROM p_purchase_date OR event.verified_at IS NULL)
  THEN RETURN NULL; END IF;

  SELECT coalesce(initial_granted_coins,coins) INTO granted FROM public.gacha_coin_purchase_credits
  WHERE transaction_id=p_transaction_id AND user_id=p_user_id AND product_id=p_product_id AND coins=pack;
  IF FOUND THEN RETURN granted; END IF;

  IF event.revocation_date IS NULL THEN
    IF p_signed_revocation_date IS NOT NULL THEN RETURN NULL; END IF;
    IF public.settle_authorized_apple_coin_checkout(p_user_id,p_token,p_product_id,p_transaction_id,p_purchase_date)
    THEN RETURN pack; END IF;
    RETURN NULL;
  END IF;
  IF p_signed_revocation_date IS NOT NULL AND p_signed_revocation_date<>event.revocation_date THEN RETURN NULL; END IF;

  SELECT a.* INTO adjustment FROM public.apple_coin_refund_wallet_adjustments a
  JOIN public.apple_coin_refund_dispositions d USING(transaction_id,notification_signed_at)
  WHERE a.transaction_id=p_transaction_id AND d.refunded
    AND event.revocation_date BETWEEN event.purchase_date AND d.notification_signed_at
    AND a.target_coins<pack AND a.debited_coins=0;
  IF NOT FOUND THEN RETURN NULL; END IF;

  granted := pack-adjustment.target_coins;
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins,initial_granted_coins,verified_at)
  VALUES(p_transaction_id,p_user_id,p_product_id,pack,granted,pg_catalog.now());
  INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(p_user_id,granted)
  ON CONFLICT(user_id) DO UPDATE SET balance=public.gacha_coin_wallets.balance+EXCLUDED.balance;
  -- Coins withheld at delivery have the same accounting effect as a debit.
  UPDATE public.apple_coin_refund_wallet_adjustments SET debited_coins=target_coins WHERE transaction_id=p_transaction_id;
  UPDATE public.apple_purchase_claims SET environment='Production',status='verified',
    verified_at=coalesce(verified_at,pg_catalog.now()) WHERE transaction_id=p_transaction_id;
  UPDATE public.apple_coin_checkout_authorizations SET transaction_id=p_transaction_id WHERE token=p_token;
  RETURN granted;
END;
$function$;

-- Recover from the signature-verified refund webhook even if the device was
-- shut down before submitting the claim. The signed token must bind a started
-- general checkout. No legacy pilot or unrelated account can create a claim.
CREATE FUNCTION public.apply_verified_apple_coin_refund_and_recover_checkout(
  p_token uuid,p_product_id text,p_transaction_id text,p_purchase_date timestamptz,
  p_signed_at timestamptz,p_revocation_date timestamptz,p_refunded boolean,p_percentage integer
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  buyer uuid;
  granted integer;
BEGIN
  IF NOT public.apply_verified_apple_coin_refund(p_token,p_product_id,p_transaction_id,p_purchase_date,
     p_signed_at,p_revocation_date,p_refunded,p_percentage) THEN RETURN false; END IF;
  IF NOT p_refunded OR p_percentage>=100000 OR EXISTS (
    SELECT 1 FROM public.gacha_coin_purchase_credits WHERE transaction_id=p_transaction_id
  ) THEN RETURN true; END IF;

  SELECT user_id INTO buyer FROM public.apple_coin_checkout_authorizations
  WHERE token=p_token AND transaction_id=p_transaction_id AND product_id=p_product_id
    AND started_at<=p_purchase_date;
  IF NOT FOUND THEN RETURN true; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.apple_coin_refund_dispositions
      WHERE transaction_id=p_transaction_id AND notification_signed_at=p_signed_at AND refunded)
  THEN RETURN true; END IF;

  INSERT INTO public.apple_purchase_claims(transaction_id,original_transaction_id,user_id,product_id,environment,status)
  VALUES(p_transaction_id,p_transaction_id,buyer,p_product_id,'Production','pending')
  ON CONFLICT DO NOTHING;
  granted := public.settle_authorized_apple_coin_net_checkout(buyer,p_token,p_product_id,
    p_transaction_id,p_purchase_date,p_revocation_date);
  IF granted IS NULL THEN RAISE EXCEPTION 'apple_net_refund_checkout_conflict'; END IF;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.apply_verified_apple_coin_refund_and_recover_checkout(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean,integer)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verified_apple_coin_refund_and_recover_checkout(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean,integer)
TO service_role;

CREATE TABLE public.apple_refund_operators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE TABLE public.apple_refund_operator_audit (
  operation_id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  transaction_id text NOT NULL,
  case_reference text NOT NULL CHECK (case_reference ~ '^[A-Z0-9-]{6,40}$'),
  notification_signed_at timestamptz NOT NULL,
  collected_coins integer NOT NULL CHECK (collected_coins>0),
  coins_remaining integer NOT NULL CHECK (coins_remaining>=0),
  recorded_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE public.apple_refund_operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apple_refund_operator_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_refund_operators, public.apple_refund_operator_audit FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.collect_apple_refund_shortfall(
  p_operation_id uuid, p_transaction_id text, p_expected_signed_at timestamptz, p_case_reference text
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  actor uuid := auth.uid();
  buyer uuid;
  adjustment public.apple_coin_refund_wallet_adjustments%ROWTYPE;
  audit public.apple_refund_operator_audit%ROWTYPE;
  available bigint;
  collected integer;
  remaining integer;
BEGIN
  IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  THEN RAISE EXCEPTION 'apple_refund_operator_required' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.apple_refund_operators o JOIN auth.users u ON u.id=o.user_id
  WHERE o.user_id=actor AND u.deleted_at IS NULL AND coalesce(u.banned_until,'-infinity')<=pg_catalog.now()
  FOR SHARE OF o,u;
  IF NOT FOUND THEN RAISE EXCEPTION 'apple_refund_operator_required' USING ERRCODE='42501'; END IF;
  IF p_operation_id IS NULL OR p_transaction_id IS NULL OR p_transaction_id !~ '^[0-9]{6,30}$'
    OR p_expected_signed_at IS NULL OR p_case_reference IS NULL OR p_case_reference !~ '^[A-Z0-9-]{6,40}$'
  THEN RETURN NULL; END IF;
  SELECT user_id INTO buyer FROM public.gacha_coin_purchase_credits WHERE transaction_id=p_transaction_id;
  IF buyer IS NULL THEN RETURN NULL; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(buyer::text,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:'||p_transaction_id,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:'||p_transaction_id,0));

  SELECT * INTO audit FROM public.apple_refund_operator_audit WHERE operation_id=p_operation_id;
  IF FOUND THEN
    IF audit.operator_id=actor AND audit.transaction_id=p_transaction_id AND audit.case_reference=p_case_reference
      AND audit.notification_signed_at=p_expected_signed_at THEN RETURN audit.collected_coins; END IF;
    RAISE EXCEPTION 'apple_refund_operation_conflict';
  END IF;
  SELECT a.* INTO adjustment FROM public.apple_coin_refund_wallet_adjustments a
  JOIN public.apple_coin_refund_dispositions d USING(transaction_id,notification_signed_at)
  JOIN public.apple_coin_refund_holds h USING(transaction_id)
  JOIN public.apple_iap_events e USING(transaction_id)
  WHERE a.transaction_id=p_transaction_id AND a.notification_signed_at=p_expected_signed_at AND d.refunded
    AND e.environment='Production' AND e.user_id=buyer AND h.user_id=buyer AND e.revocation_date=h.revocation_date
    AND a.target_coins>a.debited_coins;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT balance INTO available FROM public.gacha_coin_wallets WHERE user_id=buyer FOR UPDATE;
  collected := least(coalesce(available,0),adjustment.target_coins-adjustment.debited_coins);
  IF collected=0 THEN RETURN 0; END IF;
  remaining := adjustment.target_coins-adjustment.debited_coins-collected;
  UPDATE public.gacha_coin_wallets SET balance=balance-collected WHERE user_id=buyer;
  UPDATE public.apple_coin_refund_wallet_adjustments SET debited_coins=debited_coins+collected
  WHERE transaction_id=p_transaction_id;
  IF remaining=0 THEN
    DELETE FROM public.apple_coin_refund_holds WHERE transaction_id=p_transaction_id AND user_id=buyer;
  END IF;
  INSERT INTO public.apple_refund_operator_audit(operation_id,operator_id,transaction_id,case_reference,
      notification_signed_at,collected_coins,coins_remaining)
  VALUES(p_operation_id,actor,p_transaction_id,p_case_reference,p_expected_signed_at,collected,remaining);
  RETURN collected;
END;
$function$;

REVOKE ALL ON FUNCTION public.settle_authorized_apple_coin_net_checkout(uuid,uuid,text,text,timestamptz,timestamptz)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_authorized_apple_coin_net_checkout(uuid,uuid,text,text,timestamptz,timestamptz)
TO service_role;
REVOKE ALL ON FUNCTION public.collect_apple_refund_shortfall(uuid,text,timestamptz,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.collect_apple_refund_shortfall(uuid,text,timestamptz,text) TO authenticated;
COMMIT;
