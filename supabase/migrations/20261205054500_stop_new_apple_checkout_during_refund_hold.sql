BEGIN;
-- Pending payments still use the original settlement path. Prevent a new
-- purchase from adding coins that an unresolved refund would prevent using.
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
    AND NOT EXISTS (SELECT 1 FROM public.apple_coin_refund_holds h WHERE h.user_id=p_user_id)
    AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id=p_user_id AND u.deleted_at IS NULL
      AND coalesce(u.banned_until,'-infinity') <= pg_catalog.now()
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"kid_mode":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"minor":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"iap_disabled":true}');
$body$;
COMMIT;
