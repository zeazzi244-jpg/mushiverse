BEGIN;
CREATE TRIGGER apple_approval_stage_fixture
  BEFORE INSERT OR UPDATE ON public.apple_coin_pack_catalog
  FOR EACH ROW EXECUTE FUNCTION public.guard_apple_coin_catalog_sale();
DO $test$
DECLARE
  pilot uuid := '83600000-0000-4000-8000-000000000001';
  buyer uuid := '83600000-0000-4000-8000-000000000002';
  pack integer;
  sku text;
  permit uuid;
BEGIN
  INSERT INTO auth.users(id) VALUES(pilot),(buyer);
  INSERT INTO public.apple_iap_events(transaction_id,original_transaction_id,user_id,product_id,environment,purchase_date)
    VALUES('836100','836100',pilot,'mushiverse.coins.100','Production',now());
  INSERT INTO public.gacha_coin_purchase_credits(transaction_id,user_id,product_id,coins)
    VALUES('836100',pilot,'mushiverse.coins.100',100);
  INSERT INTO public.apple_coin_owner_pilot(user_id,expires_at,settled_transaction_id)
    VALUES(pilot,now(),'836100');
  UPDATE public.billing_settings SET billing_mode='live',checkout_enabled=true,ios_iap_ready=true WHERE singleton;
  UPDATE public.apple_iap_verification_gate SET sandbox_purchase_proven=true,server_jws_verified=true WHERE singleton;
  UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true WHERE product_id='mushiverse.coins.100';
  ASSERT public.list_apple_coin_checkout_products(buyer)=array['mushiverse.coins.100'];
  FOREACH pack IN ARRAY array[300,500,1200,2500,5500,12000] LOOP
    sku := 'mushiverse.coins.'||pack;
    ASSERT public.begin_apple_coin_checkout(buyer,sku) IS NULL;
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=true WHERE product_id=sku;
    ASSERT public.list_apple_coin_checkout_products(buyer)=array['mushiverse.coins.100',sku];
    permit:=public.begin_apple_coin_checkout(buyer,sku);
    ASSERT permit IS NOT NULL;
    ASSERT public.cancel_apple_coin_checkout(buyer,permit);
    UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=false WHERE product_id=sku;
    ASSERT public.list_apple_coin_checkout_products(buyer)=array['mushiverse.coins.100'];
  END LOOP;
END
$test$;
ROLLBACK;
