BEGIN;

-- Extend catalog validation to the seven supported packs without opening sales.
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
  ) OR NOT EXISTS (
    SELECT 1 FROM public.apple_coin_owner_pilot pilot
    JOIN public.apple_iap_events event
      ON event.transaction_id = pilot.settled_transaction_id AND event.user_id = pilot.user_id
    JOIN public.gacha_coin_purchase_credits credit
      ON credit.transaction_id = event.transaction_id AND credit.user_id = event.user_id
    WHERE NOT pilot.enabled AND event.environment = 'Production'
      AND event.revocation_date IS NULL AND event.product_id = 'mushiverse.coins.100'
      AND credit.product_id = event.product_id AND credit.coins = 100
  ) THEN
    RAISE EXCEPTION 'apple_iap_release_gate_closed' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$guard$;

REVOKE ALL ON FUNCTION public.guard_apple_coin_catalog_sale()
  FROM PUBLIC, anon, authenticated;

COMMIT;
