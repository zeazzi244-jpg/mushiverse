-- Stage an explicit, single-account authorization record. No purchase is
-- enabled by applying this migration. Existing billing and settlement gates
-- remain authoritative until the pilot is wired through every layer.
CREATE TABLE IF NOT EXISTS public.apple_coin_owner_pilot (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton IS TRUE),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL
);
ALTER TABLE public.apple_coin_owner_pilot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.apple_coin_owner_pilot FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.apple_coin_owner_pilot TO service_role;

CREATE OR REPLACE FUNCTION public.is_apple_coin_owner_pilot_allowed(
  p_user_id uuid, p_product_id text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT COALESCE(p_product_id = 'mushiverse.coins.100' AND EXISTS (
    SELECT 1
      FROM public.apple_coin_owner_pilot p
      JOIN auth.users u ON u.id = p.user_id
      JOIN public.apple_iap_verification_gate g ON g.singleton IS TRUE
      JOIN public.billing_settings b ON b.singleton IS TRUE
     WHERE p.singleton IS TRUE AND p.enabled IS TRUE
       AND p.user_id = p_user_id AND p.expires_at > pg_catalog.now()
       AND g.sandbox_purchase_proven IS TRUE
       AND b.billing_mode = 'off' AND b.checkout_enabled IS FALSE
       AND b.ios_iap_ready IS FALSE
       AND COALESCE(u.raw_app_meta_data->'kid_mode', 'false'::jsonb) <> 'true'::jsonb
       AND COALESCE(u.raw_app_meta_data->'minor', 'false'::jsonb) <> 'true'::jsonb
       AND COALESCE(u.raw_app_meta_data->'iap_disabled', 'false'::jsonb) <> 'true'::jsonb
       AND NOT EXISTS (SELECT 1 FROM public.apple_coin_pack_catalog c WHERE c.is_sale_enabled IS TRUE)
  ), false);
$function$;
REVOKE ALL ON FUNCTION public.is_apple_coin_owner_pilot_allowed(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_apple_coin_owner_pilot_allowed(uuid,text) TO service_role;
