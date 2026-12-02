BEGIN;
CREATE TABLE public.apple_coin_checkout_authorizations (
  token uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES public.apple_coin_pack_catalog(product_id),
  reserved_at timestamptz NOT NULL,
  checkout_until timestamptz NOT NULL,
  started_at timestamptz,
  cancelled_at timestamptz,
  transaction_id text UNIQUE,
  CHECK (checkout_until > reserved_at)
);
CREATE INDEX apple_coin_checkout_by_user ON public.apple_coin_checkout_authorizations(user_id, checkout_until);
ALTER TABLE public.apple_coin_checkout_authorizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_coin_checkout_authorizations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.apple_coin_checkout_authorizations TO service_role;

-- Keep the last verified Apple disposition, including when a reversal arrives
-- first. A replay or an older notification cannot override it.
CREATE TABLE public.apple_coin_refund_dispositions (
  transaction_id text PRIMARY KEY REFERENCES public.apple_iap_events(transaction_id) ON DELETE CASCADE,
  notification_signed_at timestamptz NOT NULL,
  refunded boolean NOT NULL
);
ALTER TABLE public.apple_coin_refund_dispositions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_coin_refund_dispositions FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.list_apple_coin_checkout_products(p_user_id uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $body$
  SELECT coalesce(pg_catalog.array_agg(c.product_id ORDER BY c.coins),'{}'::text[])
  FROM public.apple_coin_pack_catalog c
  WHERE c.is_sale_enabled AND c.coins IN (100,300,500,1200,2500,5500,12000)
    AND c.product_id='mushiverse.coins.'||c.coins::text
    AND EXISTS (SELECT 1 FROM public.billing_settings WHERE singleton AND billing_mode='live'
      AND checkout_enabled AND ios_iap_ready)
    AND EXISTS (SELECT 1 FROM public.apple_iap_verification_gate WHERE singleton AND server_jws_verified AND sandbox_purchase_proven)
    AND EXISTS (SELECT 1 FROM public.apple_coin_owner_pilot p
      JOIN public.apple_iap_events e ON e.transaction_id=p.settled_transaction_id AND e.user_id=p.user_id
      JOIN public.gacha_coin_purchase_credits k ON k.transaction_id=e.transaction_id AND k.user_id=p.user_id
      WHERE NOT p.enabled AND e.environment='Production' AND e.revocation_date IS NULL
        AND e.product_id='mushiverse.coins.100' AND k.product_id=e.product_id AND k.coins=100)
    AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id=p_user_id AND u.deleted_at IS NULL
      AND coalesce(u.banned_until,'-infinity') <= pg_catalog.now()
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"kid_mode":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"minor":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"iap_disabled":true}');
$body$;

CREATE FUNCTION public.begin_apple_coin_checkout(p_user_id uuid, p_product_id text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
DECLARE v_token uuid;
DECLARE v_now timestamptz;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  v_now := pg_catalog.date_trunc('milliseconds', pg_catalog.clock_timestamp());
  -- Make a sales-pause update serialization point for authorization issuance.
  PERFORM 1 FROM public.billing_settings b WHERE b.singleton = true AND b.billing_mode = 'live'
    AND b.checkout_enabled AND b.ios_iap_ready FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  PERFORM 1 FROM public.apple_iap_verification_gate g WHERE g.singleton = true
    AND g.server_jws_verified AND g.sandbox_purchase_proven FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  PERFORM 1 FROM public.apple_coin_pack_catalog c WHERE c.product_id = p_product_id AND c.is_sale_enabled FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF NOT coalesce(p_product_id=ANY(public.list_apple_coin_checkout_products(p_user_id)),false)
    OR EXISTS (SELECT 1 FROM public.apple_coin_checkout_authorizations a WHERE a.user_id = p_user_id
      AND (a.started_at IS NOT NULL OR a.checkout_until > v_now) AND a.cancelled_at IS NULL AND a.transaction_id IS NULL)
  THEN RETURN NULL; END IF;

  INSERT INTO public.apple_coin_checkout_authorizations (user_id,product_id,reserved_at,checkout_until)
  VALUES (p_user_id,p_product_id,v_now,v_now+interval '20 minutes') RETURNING token INTO v_token;
  RETURN v_token;
END;
$body$;

-- Unused reservations expire. Once the device may have entered StoreKit,
-- keep the account locked until verified settlement or an explicit cancellation.
CREATE FUNCTION public.start_apple_coin_checkout(p_user_id uuid,p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
DECLARE v_product_id text;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  SELECT product_id INTO v_product_id FROM public.apple_coin_checkout_authorizations WHERE token=p_token AND user_id=p_user_id;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.billing_settings WHERE singleton AND billing_mode='live' AND checkout_enabled AND ios_iap_ready FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.apple_iap_verification_gate WHERE singleton AND server_jws_verified AND sandbox_purchase_proven FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.apple_coin_pack_catalog WHERE product_id=v_product_id AND is_sale_enabled FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.apple_coin_checkout_authorizations a
    SET started_at=pg_catalog.date_trunc('milliseconds',pg_catalog.clock_timestamp())
    WHERE a.token=p_token AND a.user_id=p_user_id AND a.cancelled_at IS NULL
      AND a.transaction_id IS NULL AND a.started_at IS NULL
      AND a.checkout_until>pg_catalog.clock_timestamp()
      AND a.product_id=ANY(public.list_apple_coin_checkout_products(p_user_id));
  RETURN FOUND;
END;
$body$;

CREATE FUNCTION public.cancel_apple_coin_checkout(p_user_id uuid,p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  UPDATE public.apple_coin_checkout_authorizations SET cancelled_at=coalesce(cancelled_at,pg_catalog.clock_timestamp())
  WHERE token=p_token AND user_id=p_user_id AND transaction_id IS NULL;
  RETURN FOUND;
END;
$body$;

CREATE FUNCTION public.settle_authorized_apple_coin_checkout(
  p_user_id uuid,p_token uuid,p_product_id text,p_transaction_id text,p_purchase_date timestamptz
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
DECLARE v_coins integer;
DECLARE v_auth public.apple_coin_checkout_authorizations%ROWTYPE;
DECLARE v_claim public.apple_purchase_claims%ROWTYPE;
DECLARE v_event public.apple_iap_events%ROWTYPE;
BEGIN
  IF p_user_id IS NULL OR p_transaction_id IS NULL OR p_transaction_id !~ '^[0-9]{6,30}$'
    OR p_purchase_date IS NULL OR p_purchase_date > pg_catalog.now()+interval '5 minutes'
  THEN RETURN false; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:'||p_transaction_id,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:'||p_transaction_id,0));

  SELECT * INTO v_auth FROM public.apple_coin_checkout_authorizations WHERE token=p_token FOR UPDATE;
  IF NOT FOUND OR v_auth.user_id IS DISTINCT FROM p_user_id OR v_auth.product_id IS DISTINCT FROM p_product_id
    OR v_auth.started_at IS NULL OR p_purchase_date < v_auth.started_at
    OR (v_auth.transaction_id IS NOT NULL AND v_auth.transaction_id <> p_transaction_id)
  THEN RETURN false; END IF;

  SELECT coins INTO v_coins FROM public.apple_coin_pack_catalog WHERE product_id=p_product_id;
  IF p_product_id IS DISTINCT FROM ('mushiverse.coins.'||v_coins::text)
    OR v_coins IS NULL OR v_coins NOT IN (100,300,500,1200,2500,5500,12000)
  THEN RETURN false; END IF;

  SELECT * INTO v_claim FROM public.apple_purchase_claims WHERE transaction_id=p_transaction_id FOR UPDATE;
  IF NOT FOUND OR v_claim.user_id IS DISTINCT FROM p_user_id OR v_claim.product_id IS DISTINCT FROM p_product_id
    OR v_claim.original_transaction_id IS DISTINCT FROM p_transaction_id OR v_claim.status NOT IN ('pending','verified')
    OR (v_claim.environment IS NOT NULL AND v_claim.environment <> 'Production')
  THEN RETURN false; END IF;

  SELECT * INTO v_event FROM public.apple_iap_events WHERE transaction_id=p_transaction_id FOR UPDATE;
  IF FOUND THEN
    IF v_event.user_id IS DISTINCT FROM p_user_id OR v_event.product_id IS DISTINCT FROM p_product_id
      OR v_event.original_transaction_id IS DISTINCT FROM p_transaction_id
      OR v_event.environment IS DISTINCT FROM 'Production' OR v_event.purchase_date IS DISTINCT FROM p_purchase_date
      OR v_event.revocation_date IS NOT NULL
    THEN RETURN false; END IF;
  ELSE
    INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date,verified_at)
    VALUES(p_transaction_id,p_transaction_id,p_user_id,p_product_id,'Production',p_purchase_date,pg_catalog.now());
  END IF;

  UPDATE public.apple_purchase_claims SET environment='Production',status='verified',
    verified_at=coalesce(verified_at,pg_catalog.now()) WHERE transaction_id=p_transaction_id;
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins,verified_at)
  VALUES(p_transaction_id,p_user_id,p_product_id,v_coins,pg_catalog.now()) ON CONFLICT(transaction_id) DO NOTHING;
  IF FOUND THEN
    INSERT INTO public.gacha_coin_wallets(user_id,balance) VALUES(p_user_id,v_coins)
    ON CONFLICT(user_id) DO UPDATE SET balance=public.gacha_coin_wallets.balance+EXCLUDED.balance;
  ELSIF NOT EXISTS (SELECT 1 FROM public.gacha_coin_purchase_credits WHERE transaction_id=p_transaction_id
    AND user_id=p_user_id AND product_id=p_product_id AND coins=v_coins)
  THEN RAISE EXCEPTION 'apple_checkout_credit_conflict'; END IF;
  UPDATE public.apple_coin_checkout_authorizations SET transaction_id=p_transaction_id WHERE token=p_token;
  RETURN true;
END;
$body$;

CREATE FUNCTION public.record_verified_apple_coin_disposition(
  p_token uuid,p_product_id text,p_transaction_id text,p_purchase_date timestamptz,
  p_signed_at timestamptz,p_revocation_date timestamptz,p_refunded boolean
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
DECLARE v_user_id uuid;
DECLARE v_auth public.apple_coin_checkout_authorizations%ROWTYPE;
DECLARE v_event public.apple_iap_events%ROWTYPE;
DECLARE v_state public.apple_coin_refund_dispositions%ROWTYPE;
DECLARE v_credit public.gacha_coin_purchase_credits%ROWTYPE;
BEGIN
  IF p_token IS NULL OR p_transaction_id IS NULL OR p_transaction_id !~ '^[0-9]{6,30}$'
    OR p_purchase_date IS NULL OR p_signed_at IS NULL OR p_refunded IS NULL
    OR p_signed_at < p_purchase_date OR p_signed_at > pg_catalog.now()+interval '5 minutes'
    OR (p_refunded AND (p_revocation_date IS NULL OR p_revocation_date < p_purchase_date OR p_revocation_date > p_signed_at))
    OR NOT EXISTS (SELECT 1 FROM public.apple_coin_pack_catalog WHERE product_id=p_product_id
      AND coins IN (100,300,500,1200,2500,5500,12000) AND product_id='mushiverse.coins.'||coins::text)
  THEN RETURN false; END IF;

  SELECT user_id INTO v_user_id FROM public.apple_coin_checkout_authorizations WHERE token=p_token;
  v_user_id := coalesce(v_user_id,p_token);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-credit:'||p_transaction_id,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-original:'||p_transaction_id,0));

  SELECT * INTO v_auth FROM public.apple_coin_checkout_authorizations WHERE token=p_token FOR UPDATE;
  IF FOUND AND (v_auth.user_id IS DISTINCT FROM v_user_id OR v_auth.product_id IS DISTINCT FROM p_product_id
     OR v_auth.started_at IS NULL OR p_purchase_date < v_auth.started_at OR (v_auth.transaction_id IS NOT NULL AND v_auth.transaction_id<>p_transaction_id))
  THEN RETURN false; END IF;

  SELECT * INTO v_event FROM public.apple_iap_events WHERE transaction_id=p_transaction_id FOR UPDATE;
  IF FOUND THEN
    IF v_event.user_id IS DISTINCT FROM v_user_id OR v_event.product_id IS DISTINCT FROM p_product_id
      OR v_event.original_transaction_id IS DISTINCT FROM p_transaction_id
      OR v_event.environment IS DISTINCT FROM 'Production' OR v_event.purchase_date IS DISTINCT FROM p_purchase_date
    THEN RETURN false; END IF;
  ELSE
    IF v_auth.token IS NULL AND NOT EXISTS (SELECT 1 FROM public.apple_coin_owner_pilot p
      WHERE p.user_id=v_user_id AND p_product_id='mushiverse.coins.100'
      AND p_purchase_date BETWEEN greatest(p.authorized_at,p.checkout_reserved_at) AND p.expires_at
      AND p.checkout_reserved_at IS NOT NULL
      AND (p.settled_transaction_id IS NULL OR p.settled_transaction_id=p_transaction_id))
    THEN RETURN false; END IF;
    INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date,verified_at)
    VALUES(p_transaction_id,p_transaction_id,v_user_id,p_product_id,'Production',p_purchase_date,pg_catalog.now());
  END IF;

  SELECT * INTO v_state FROM public.apple_coin_refund_dispositions WHERE transaction_id=p_transaction_id;
  IF FOUND AND (v_state.notification_signed_at > p_signed_at OR
    (v_state.notification_signed_at=p_signed_at AND (v_state.refunded OR NOT p_refunded)))
  THEN RETURN true; END IF;
  -- Legacy holds predate the disposition ledger. A stale reversal cannot remove one.
  IF NOT p_refunded AND NOT EXISTS (SELECT 1 FROM public.apple_coin_refund_dispositions WHERE transaction_id=p_transaction_id)
    AND v_event.revocation_date IS NOT NULL AND p_signed_at <= v_event.revocation_date
  THEN RETURN true; END IF;

  SELECT * INTO v_credit FROM public.gacha_coin_purchase_credits WHERE transaction_id=p_transaction_id;
  IF FOUND AND (v_credit.user_id IS DISTINCT FROM v_user_id OR v_credit.product_id IS DISTINCT FROM p_product_id
    OR p_product_id IS DISTINCT FROM ('mushiverse.coins.'||v_credit.coins::text))
  THEN RAISE EXCEPTION 'apple_refund_credit_conflict'; END IF;
  IF p_refunded AND v_credit.transaction_id IS NOT NULL THEN
    INSERT INTO public.apple_coin_refund_holds(transaction_id,user_id,revocation_date)
    VALUES(p_transaction_id,v_user_id,p_revocation_date)
    ON CONFLICT(transaction_id) DO UPDATE SET revocation_date=EXCLUDED.revocation_date
    WHERE public.apple_coin_refund_holds.user_id=EXCLUDED.user_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'apple_refund_hold_conflict'; END IF;
  ELSIF NOT p_refunded THEN
    -- Holds block paid spending without debiting the ledger. Removing exactly
    -- this hold restores access to the original credit, without a second grant.
    DELETE FROM public.apple_coin_refund_holds WHERE transaction_id=p_transaction_id AND user_id=v_user_id;
  END IF;
  UPDATE public.apple_iap_events SET revocation_date=CASE WHEN p_refunded THEN p_revocation_date ELSE NULL END
    WHERE transaction_id=p_transaction_id;
  INSERT INTO public.apple_coin_refund_dispositions VALUES(p_transaction_id,p_signed_at,p_refunded)
    ON CONFLICT(transaction_id) DO UPDATE SET notification_signed_at=EXCLUDED.notification_signed_at,refunded=EXCLUDED.refunded;
  IF v_auth.token IS NOT NULL THEN
    UPDATE public.apple_coin_checkout_authorizations SET transaction_id=p_transaction_id WHERE token=p_token;
  END IF;
  RETURN true;
END;
$body$;

REVOKE ALL ON FUNCTION public.list_apple_coin_checkout_products(uuid), public.begin_apple_coin_checkout(uuid,text), public.start_apple_coin_checkout(uuid,uuid), public.cancel_apple_coin_checkout(uuid,uuid),
  public.settle_authorized_apple_coin_checkout(uuid,uuid,text,text,timestamptz),
  public.record_verified_apple_coin_disposition(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_apple_coin_checkout_products(uuid), public.begin_apple_coin_checkout(uuid,text), public.start_apple_coin_checkout(uuid,uuid), public.cancel_apple_coin_checkout(uuid,uuid),
  public.settle_authorized_apple_coin_checkout(uuid,uuid,text,text,timestamptz),
  public.record_verified_apple_coin_disposition(uuid,text,text,timestamptz,timestamptz,timestamptz,boolean)
  TO service_role;
COMMIT;
