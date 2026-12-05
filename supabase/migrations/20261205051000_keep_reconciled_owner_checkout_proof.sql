BEGIN;

-- The settled, signed pilot checkout remains launch evidence after its
-- signed full refund has been reconciled. Keep every independent gate.
CREATE FUNCTION public.has_verified_apple_coin_owner_checkout_proof()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.apple_coin_owner_pilot p
    JOIN public.apple_iap_events e ON e.transaction_id=p.settled_transaction_id AND e.user_id=p.user_id
    JOIN public.gacha_coin_purchase_credits c ON c.transaction_id=e.transaction_id AND c.user_id=e.user_id
    WHERE p.singleton AND NOT p.enabled AND e.environment='Production'
      AND e.original_transaction_id=e.transaction_id AND e.verified_at IS NOT NULL
      AND e.product_id='mushiverse.coins.100' AND c.product_id=e.product_id AND c.coins=100
      AND (e.revocation_date IS NULL OR EXISTS (
        SELECT 1 FROM public.apple_coin_refund_dispositions d
        JOIN public.apple_owner_pilot_refund_adjustments a USING(transaction_id)
        WHERE d.transaction_id=e.transaction_id AND d.refunded AND d.notification_signed_at>=e.revocation_date
          AND a.coins=c.coins AND a.restored_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.apple_coin_refund_holds h WHERE h.transaction_id=e.transaction_id)
      ))
  );
$function$;
REVOKE ALL ON FUNCTION public.has_verified_apple_coin_owner_checkout_proof() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_verified_apple_coin_owner_checkout_proof() TO service_role;

CREATE OR REPLACE FUNCTION public.list_apple_coin_checkout_products(p_user_id uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $body$
  SELECT coalesce(pg_catalog.array_agg(c.product_id ORDER BY c.coins),'{}'::text[])
  FROM public.apple_coin_pack_catalog c
  WHERE c.is_sale_enabled AND c.coins IN (100,300,500,1200,2500,5500,12000)
    AND c.product_id='mushiverse.coins.'||c.coins::text
    AND EXISTS (SELECT 1 FROM public.billing_settings WHERE singleton AND billing_mode='live'
      AND checkout_enabled AND ios_iap_ready)
    AND EXISTS (SELECT 1 FROM public.apple_iap_verification_gate WHERE singleton AND server_jws_verified AND sandbox_purchase_proven)
    AND public.has_verified_apple_coin_owner_checkout_proof()
    AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id=p_user_id AND u.deleted_at IS NULL
      AND coalesce(u.banned_until,'-infinity') <= pg_catalog.now()
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"kid_mode":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"minor":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"iap_disabled":true}');
$body$;

CREATE OR REPLACE FUNCTION public.guard_apple_coin_catalog_sale()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $guard$
BEGIN
  IF NEW.is_sale_enabled IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  IF NEW.coins NOT IN (100, 300, 500, 1200, 2500, 5500, 12000)
    OR NEW.product_id IS DISTINCT FROM 'mushiverse.coins.' || NEW.coins::text
  THEN
    RAISE EXCEPTION 'apple_iap_product_not_approved' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.billing_settings
    WHERE singleton AND billing_mode = 'live' AND checkout_enabled AND ios_iap_ready
  ) OR NOT EXISTS (
    SELECT 1 FROM public.apple_iap_verification_gate
    WHERE singleton AND server_jws_verified AND sandbox_purchase_proven
  ) OR NOT public.has_verified_apple_coin_owner_checkout_proof() THEN
    RAISE EXCEPTION 'apple_iap_release_gate_closed' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$guard$;


COMMIT;
