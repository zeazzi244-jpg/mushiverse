BEGIN;

-- The legacy service-only spend path must share the paid draw hold and lock.
CREATE OR REPLACE FUNCTION public.spend_gacha_coins_server(p_spend_id text, p_user_id uuid, p_coins integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_balance bigint; v_rows integer;
begin
 if p_user_id is null or p_spend_id is null or length(p_spend_id)<8 or p_coins not in (50,450) then raise exception 'invalid spend'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 if exists (select 1 from public.apple_coin_refund_holds where user_id=p_user_id) then return false; end if;
 if exists(select 1 from public.gacha_coin_spends where spend_id=p_spend_id) then return false; end if;
 select balance into v_balance from public.gacha_coin_wallets where user_id=p_user_id for update;
 if coalesce(v_balance,0)<p_coins then return false; end if;
 update public.gacha_coin_wallets set balance=balance-p_coins where user_id=p_user_id;
 insert into public.gacha_coin_spends(spend_id,user_id,coins) values(p_spend_id,p_user_id,p_coins);
 return true;
end $function$
;

-- A pause deactivates only Apple sales and permits already paid transactions
-- to use the existing verified settlement path.
CREATE FUNCTION public.pause_apple_coin_sales()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  UPDATE public.billing_settings SET ios_iap_ready=false WHERE singleton AND ios_iap_ready;
  UPDATE public.apple_coin_pack_catalog SET is_sale_enabled=false WHERE is_sale_enabled;
END;
$function$;

CREATE FUNCTION public.apple_coin_refund_operational_status()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT pg_catalog.jsonb_build_object(
    'sale_enabled_products', (SELECT count(*) FROM public.apple_coin_pack_catalog WHERE is_sale_enabled),
    'ios_iap_ready', coalesce((SELECT ios_iap_ready FROM public.billing_settings WHERE singleton),false),
    'refund_holds', count(*),
    'unaccounted_refund_holds', count(*) FILTER(WHERE a.transaction_id IS NULL),
    'refund_shortfall_coins', coalesce(sum(a.target_coins-a.debited_coins),0)
  )
  FROM public.apple_coin_refund_holds h
  LEFT JOIN public.apple_coin_refund_wallet_adjustments a USING(transaction_id);
$function$;

REVOKE ALL ON FUNCTION public.spend_gacha_coins_server(text,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spend_gacha_coins_server(text,uuid,integer) TO service_role;

REVOKE ALL ON FUNCTION public.pause_apple_coin_sales(), public.apple_coin_refund_operational_status()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pause_apple_coin_sales(), public.apple_coin_refund_operational_status()
TO service_role;
COMMIT;
