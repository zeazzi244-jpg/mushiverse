BEGIN;

-- Keep the immutable sandbox credit receipt and track its current disposition separately.
CREATE TABLE public.apple_sandbox_coin_dispositions (
  transaction_id text PRIMARY KEY REFERENCES public.apple_sandbox_coin_credits(transaction_id) ON DELETE CASCADE,
  notification_signed_at timestamptz NOT NULL,
  refunded boolean NOT NULL
);
ALTER TABLE public.apple_sandbox_coin_dispositions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_sandbox_coin_dispositions FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.record_apple_sandbox_coin_disposition(
  p_transaction_id text, p_user_id uuid, p_signed_at timestamptz, p_refunded boolean
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $body$
BEGIN
  IF p_signed_at IS NULL OR p_refunded IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM public.apple_sandbox_coin_credits
  WHERE transaction_id=p_transaction_id AND user_id=p_user_id AND coins=100 FOR KEY SHARE;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO public.apple_sandbox_coin_dispositions(transaction_id,notification_signed_at,refunded)
  VALUES(p_transaction_id,p_signed_at,p_refunded)
  ON CONFLICT(transaction_id) DO UPDATE
    SET notification_signed_at=EXCLUDED.notification_signed_at,refunded=EXCLUDED.refunded
  WHERE public.apple_sandbox_coin_dispositions.notification_signed_at < EXCLUDED.notification_signed_at;
  RETURN true;
END;
$body$;

CREATE FUNCTION public.get_apple_sandbox_coin_balance(p_user_id uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $body$
  SELECT coalesce(sum(c.coins),0)
  FROM public.apple_sandbox_coin_credits c
  LEFT JOIN public.apple_sandbox_coin_dispositions d USING(transaction_id)
  WHERE c.user_id=p_user_id AND d.refunded IS DISTINCT FROM true;
$body$;

REVOKE ALL ON FUNCTION public.record_apple_sandbox_coin_disposition(text,uuid,timestamptz,boolean),
  public.get_apple_sandbox_coin_balance(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_apple_sandbox_coin_disposition(text,uuid,timestamptz,boolean),
  public.get_apple_sandbox_coin_balance(uuid) TO service_role;

COMMIT;
