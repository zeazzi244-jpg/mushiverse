-- Owner pilot settlement is isolated from general sales. No permission row is
-- inserted or enabled here. Only the trusted signature-verifying server may
-- call this function, once the complete purchase path is ready.
ALTER TABLE public.apple_coin_owner_pilot
  ADD COLUMN IF NOT EXISTS authorized_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS settled_transaction_id text;

ALTER TABLE public.apple_coin_owner_pilot ADD COLUMN IF NOT EXISTS checkout_reserved_at timestamptz;

-- A completed pilot must not authorize another purchase. Recovery is handled
-- separately by the claim and verified settlement endpoints.
CREATE OR REPLACE FUNCTION public.is_apple_coin_owner_pilot_allowed(
  p_user_id uuid, p_product_id text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT COALESCE(p_product_id = 'mushiverse.coins.100' AND EXISTS (
    SELECT 1 FROM public.apple_coin_owner_pilot p
    JOIN auth.users u ON u.id = p.user_id
    JOIN public.apple_iap_verification_gate g ON g.singleton IS TRUE
    JOIN public.billing_settings b ON b.singleton IS TRUE
    WHERE p.singleton IS TRUE AND p.enabled IS TRUE
      AND p.user_id = p_user_id AND p.expires_at > pg_catalog.now()
      AND p.settled_transaction_id IS NULL
      AND p.checkout_reserved_at IS NULL
      AND g.sandbox_purchase_proven IS TRUE
      AND b.billing_mode = 'off' AND b.checkout_enabled IS FALSE
      AND b.ios_iap_ready IS FALSE
      AND COALESCE(u.raw_app_meta_data->'kid_mode','false'::jsonb) <> 'true'::jsonb
      AND COALESCE(u.raw_app_meta_data->'minor','false'::jsonb) <> 'true'::jsonb
      AND COALESCE(u.raw_app_meta_data->'iap_disabled','false'::jsonb) <> 'true'::jsonb
      AND NOT EXISTS (SELECT 1 FROM public.apple_coin_pack_catalog c WHERE c.is_sale_enabled IS TRUE)
  ), false);
$function$;
REVOKE ALL ON FUNCTION public.is_apple_coin_owner_pilot_allowed(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_apple_coin_owner_pilot_allowed(uuid,text) TO service_role;

-- Consume the pilot's one-time checkout authorization atomically.

CREATE OR REPLACE FUNCTION public.reserve_apple_coin_owner_pilot(p_user_id uuid,p_product_id text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE v_rows integer;
BEGIN
  UPDATE public.apple_coin_owner_pilot p SET checkout_reserved_at=pg_catalog.now()
  WHERE p.singleton IS TRUE AND p.user_id=p_user_id AND p.checkout_reserved_at IS NULL
    AND public.is_apple_coin_owner_pilot_allowed(p_user_id,p_product_id);
  GET DIAGNOSTICS v_rows=ROW_COUNT;
  RETURN v_rows=1;
END;
$function$;
REVOKE ALL ON FUNCTION public.reserve_apple_coin_owner_pilot(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_apple_coin_owner_pilot(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.settle_verified_apple_owner_pilot(
  p_transaction_id text, p_original_transaction_id text, p_user_id uuid,
  p_product_id text, p_purchase_date timestamptz
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_pilot public.apple_coin_owner_pilot%ROWTYPE;
  v_claim public.apple_purchase_claims%ROWTYPE;
  v_event public.apple_iap_events%ROWTYPE;
  v_rows integer;
BEGIN
  IF p_transaction_id IS NULL OR p_transaction_id !~ '^[0-9]{6,30}$'
     OR p_original_transaction_id IS DISTINCT FROM p_transaction_id
     OR p_user_id IS NULL OR p_product_id IS DISTINCT FROM 'mushiverse.coins.100'
     OR p_purchase_date IS NULL OR p_purchase_date > pg_catalog.now() + interval '5 minutes'
  THEN RAISE EXCEPTION 'invalid_owner_pilot_input'; END IF;

  -- Serialize pilot permission, settlement, refunds and ordinary credits.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:' || p_transaction_id, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:' || p_original_transaction_id, 0));
  SELECT * INTO v_pilot FROM public.apple_coin_owner_pilot WHERE singleton IS TRUE FOR UPDATE;
  IF NOT FOUND OR v_pilot.user_id IS DISTINCT FROM p_user_id
     OR NOT EXISTS (SELECT 1 FROM public.apple_iap_verification_gate g WHERE g.singleton IS TRUE AND g.sandbox_purchase_proven IS TRUE)
     OR NOT EXISTS (SELECT 1 FROM public.billing_settings b WHERE b.singleton IS TRUE AND b.billing_mode = 'off' AND b.checkout_enabled IS FALSE AND b.ios_iap_ready IS FALSE)
     OR EXISTS (SELECT 1 FROM public.apple_coin_pack_catalog c WHERE c.is_sale_enabled IS TRUE)
     OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_user_id AND COALESCE(u.raw_app_meta_data->'kid_mode','false'::jsonb) <> 'true'::jsonb AND COALESCE(u.raw_app_meta_data->'minor','false'::jsonb) <> 'true'::jsonb AND COALESCE(u.raw_app_meta_data->'iap_disabled','false'::jsonb) <> 'true'::jsonb)
     OR v_pilot.enabled IS NOT TRUE
     OR v_pilot.checkout_reserved_at IS NULL
     OR p_purchase_date < v_pilot.checkout_reserved_at
     OR p_purchase_date < v_pilot.authorized_at
     OR p_purchase_date > v_pilot.expires_at
     OR (v_pilot.settled_transaction_id IS NOT NULL AND v_pilot.settled_transaction_id <> p_transaction_id)
  THEN RAISE EXCEPTION 'owner_pilot_not_authorized'; END IF;

  SELECT * INTO v_claim FROM public.apple_purchase_claims
   WHERE transaction_id=p_transaction_id FOR UPDATE;
  IF NOT FOUND OR v_claim.user_id IS DISTINCT FROM p_user_id
     OR v_claim.product_id IS DISTINCT FROM p_product_id
     OR v_claim.original_transaction_id IS DISTINCT FROM p_original_transaction_id
     OR (v_claim.environment IS NOT NULL AND v_claim.environment IS DISTINCT FROM 'Production')
     OR v_claim.status NOT IN ('pending','verified')
  THEN RAISE EXCEPTION 'owner_pilot_claim_mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM public.apple_purchase_claims c
      WHERE c.original_transaction_id=p_original_transaction_id
      AND (c.user_id IS DISTINCT FROM p_user_id OR c.transaction_id<>p_transaction_id OR c.product_id<>p_product_id))
     OR EXISTS (SELECT 1 FROM public.apple_iap_events e
      WHERE e.original_transaction_id=p_original_transaction_id AND e.user_id IS DISTINCT FROM p_user_id)
  THEN RAISE EXCEPTION 'owner_pilot_original_conflict'; END IF;

  SELECT * INTO v_event FROM public.apple_iap_events WHERE transaction_id=p_transaction_id FOR UPDATE;
  IF FOUND AND (v_event.user_id IS DISTINCT FROM p_user_id
     OR v_event.original_transaction_id IS DISTINCT FROM p_original_transaction_id
     OR v_event.product_id IS DISTINCT FROM p_product_id
     OR v_event.environment IS DISTINCT FROM 'Production'
     OR v_event.purchase_date IS DISTINCT FROM p_purchase_date OR v_event.revocation_date IS NOT NULL)
  THEN RAISE EXCEPTION 'owner_pilot_event_conflict'; END IF;
  IF NOT FOUND THEN
    INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date,verified_at)
    VALUES(p_transaction_id,p_original_transaction_id,p_user_id,p_product_id,'Production',p_purchase_date,pg_catalog.now());
  END IF;
  UPDATE public.apple_purchase_claims SET status='verified',environment='Production',verified_at=COALESCE(verified_at,pg_catalog.now()) WHERE transaction_id=p_transaction_id;

  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins,verified_at)
  VALUES(p_transaction_id,p_user_id,p_product_id,100,pg_catalog.now()) ON CONFLICT(transaction_id) DO NOTHING;
  GET DIAGNOSTICS v_rows=ROW_COUNT;
  IF v_rows=1 THEN
    INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(p_user_id,100)
    ON CONFLICT(user_id) DO UPDATE SET balance=public.gacha_coin_wallets.balance+EXCLUDED.balance;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.gacha_coin_purchase_credits
      WHERE transaction_id=p_transaction_id AND user_id=p_user_id AND product_id=p_product_id AND coins=100)
  THEN RAISE EXCEPTION 'owner_pilot_credit_conflict'; END IF;
  UPDATE public.apple_coin_owner_pilot SET settled_transaction_id=p_transaction_id WHERE singleton IS TRUE;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.settle_verified_apple_owner_pilot(text,text,uuid,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_verified_apple_owner_pilot(text,text,uuid,text,timestamptz) TO service_role;

-- Preserve verified revocation evidence even if StoreKit has not finished
-- settlement. This serializes with settlement using the same account and
-- transaction locks, and delegates existing credits to the refund ledger.
CREATE OR REPLACE FUNCTION public.record_apple_owner_pilot_refund(
  p_transaction_id text, p_user_id uuid, p_purchase_date timestamptz,
  p_revocation_date timestamptz
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_pilot public.apple_coin_owner_pilot%ROWTYPE;
  v_event public.apple_iap_events%ROWTYPE;
BEGIN
  IF p_transaction_id IS NULL OR p_transaction_id !~ '^[0-9]{6,30}$'
     OR p_user_id IS NULL OR p_purchase_date IS NULL OR p_revocation_date IS NULL
     OR p_revocation_date < p_purchase_date
     OR p_revocation_date > pg_catalog.now() + interval '5 minutes'
  THEN RETURN false; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:' || p_transaction_id, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:' || p_transaction_id, 0));
  SELECT * INTO v_pilot FROM public.apple_coin_owner_pilot WHERE singleton IS TRUE FOR UPDATE;
  IF NOT FOUND OR v_pilot.user_id IS DISTINCT FROM p_user_id
     OR v_pilot.checkout_reserved_at IS NULL OR p_purchase_date < v_pilot.checkout_reserved_at
     OR p_purchase_date < v_pilot.authorized_at OR p_purchase_date > v_pilot.expires_at
     OR (v_pilot.settled_transaction_id IS NOT NULL AND v_pilot.settled_transaction_id <> p_transaction_id)
  THEN RETURN false; END IF;

  IF EXISTS (SELECT 1 FROM public.gacha_coin_purchase_credits WHERE transaction_id=p_transaction_id)
  THEN RETURN public.record_apple_refund_after_verified_jws(p_transaction_id,p_user_id,p_revocation_date); END IF;

  SELECT * INTO v_event FROM public.apple_iap_events WHERE transaction_id=p_transaction_id FOR UPDATE;
  IF FOUND THEN
    RETURN v_event.user_id IS NOT DISTINCT FROM p_user_id
       AND v_event.original_transaction_id IS NOT DISTINCT FROM p_transaction_id
       AND v_event.product_id IS NOT DISTINCT FROM 'mushiverse.coins.100'
       AND v_event.environment IS NOT DISTINCT FROM 'Production'
       AND v_event.purchase_date IS NOT DISTINCT FROM p_purchase_date
       AND v_event.revocation_date IS NOT DISTINCT FROM p_revocation_date;
  END IF;

  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date,revocation_date,verified_at)
  VALUES(p_transaction_id,p_transaction_id,p_user_id,'mushiverse.coins.100','Production',p_purchase_date,p_revocation_date,pg_catalog.now());
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.record_apple_owner_pilot_refund(text,uuid,timestamptz,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_apple_owner_pilot_refund(text,uuid,timestamptz,timestamptz) TO service_role;
