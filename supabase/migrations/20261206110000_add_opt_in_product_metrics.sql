-- First-party, daily activity only. The feature starts off on every deployment.
CREATE SCHEMA mushiverse_product_metrics;
REVOKE ALL ON SCHEMA mushiverse_product_metrics FROM PUBLIC, anon, authenticated;

CREATE TABLE mushiverse_product_metrics.settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  activity_enabled boolean NOT NULL DEFAULT false,
  capture_since date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Tokyo')::date)
);
INSERT INTO mushiverse_product_metrics.settings DEFAULT VALUES;

CREATE TABLE mushiverse_product_metrics.activity_consent (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE mushiverse_product_metrics.activity_consent ENABLE ROW LEVEL SECURITY;

CREATE TABLE mushiverse_product_metrics.daily_activity (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_day date NOT NULL,
  PRIMARY KEY (user_id, activity_day)
);
CREATE INDEX product_daily_activity_by_day ON mushiverse_product_metrics.daily_activity(activity_day);
ALTER TABLE mushiverse_product_metrics.daily_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE mushiverse_product_metrics.settings ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.mushiverse_activity_preferences()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $preferences$
  SELECT jsonb_build_object(
    'available', EXISTS (
      SELECT 1 FROM mushiverse_product_metrics.settings WHERE singleton AND activity_enabled
    ) AND EXISTS (
      SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND u.deleted_at IS NULL
        AND coalesce(u.banned_until,'-infinity') <= now()
        AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"kid_mode":true}'
        AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"minor":true}'
        AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"restricted":true}'
    ),
    'allowed', EXISTS (
      SELECT 1 FROM mushiverse_product_metrics.activity_consent WHERE user_id=auth.uid()
    )
  );
$preferences$;
REVOKE ALL ON FUNCTION public.mushiverse_activity_preferences() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mushiverse_activity_preferences() TO authenticated;

CREATE FUNCTION public.record_mushiverse_activity_day()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $metrics$
DECLARE account uuid := auth.uid();
BEGIN
  IF account IS NULL OR NOT EXISTS (
    SELECT 1 FROM mushiverse_product_metrics.settings WHERE singleton AND activity_enabled
  ) OR NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id=account AND u.deleted_at IS NULL
      AND coalesce(u.banned_until,'-infinity') <= now()
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"kid_mode":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"minor":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"restricted":true}'
  ) THEN RETURN false; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mv-activity:'||account::text,0));
  IF NOT EXISTS (SELECT 1 FROM mushiverse_product_metrics.activity_consent WHERE user_id=account)
    THEN RETURN false; END IF;
  INSERT INTO mushiverse_product_metrics.daily_activity(user_id,activity_day)
    VALUES(account,(now() AT TIME ZONE 'Asia/Tokyo')::date)
    ON CONFLICT DO NOTHING;
  RETURN true;
END
$metrics$;
REVOKE ALL ON FUNCTION public.record_mushiverse_activity_day() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_mushiverse_activity_day() TO authenticated;

CREATE FUNCTION public.set_mushiverse_activity_consent(p_allowed boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $consent$
DECLARE account uuid := auth.uid();
BEGIN
  IF account IS NULL OR p_allowed IS NULL THEN RETURN false; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mv-activity:'||account::text,0));
  IF p_allowed THEN
    IF NOT EXISTS (SELECT 1 FROM mushiverse_product_metrics.settings WHERE singleton AND activity_enabled)
    OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=account AND u.deleted_at IS NULL
      AND coalesce(u.banned_until,'-infinity') <= now()
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"kid_mode":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"minor":true}'
      AND NOT coalesce(u.raw_app_meta_data,'{}'::jsonb) @> '{"restricted":true}')
      THEN RETURN false; END IF;
    INSERT INTO mushiverse_product_metrics.activity_consent VALUES(account) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM mushiverse_product_metrics.activity_consent WHERE user_id=account;
    DELETE FROM mushiverse_product_metrics.daily_activity WHERE user_id=account;
  END IF;
  RETURN true;
END
$consent$;
REVOKE ALL ON FUNCTION public.set_mushiverse_activity_consent(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_mushiverse_activity_consent(boolean) TO authenticated;

CREATE FUNCTION public.mushiverse_product_metrics_summary()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $summary$
  WITH bounds AS (
    SELECT (now() AT TIME ZONE 'Asia/Tokyo')::date AS today,
      (SELECT greatest(capture_since,(now() AT TIME ZONE 'Asia/Tokyo')::date-30)
         FROM mushiverse_product_metrics.settings WHERE singleton) AS start_day
  ), cohort AS (
    SELECT u.id,(u.created_at AT TIME ZONE 'Asia/Tokyo')::date AS joined
    FROM auth.users u, bounds b
    WHERE u.deleted_at IS NULL AND (u.created_at AT TIME ZONE 'Asia/Tokyo')::date >= b.start_day
      AND EXISTS (SELECT 1 FROM mushiverse_product_metrics.daily_activity a
                  WHERE a.user_id=u.id AND a.activity_day=(u.created_at AT TIME ZONE 'Asia/Tokyo')::date)
  ), production_since_period AS (
    SELECT e.product_id,e.transaction_id,d.refunded
    FROM public.apple_iap_events e
    JOIN public.gacha_coin_purchase_credits c ON c.transaction_id=e.transaction_id
      AND c.user_id=e.user_id AND c.product_id=e.product_id
    LEFT JOIN public.apple_coin_refund_dispositions d ON d.transaction_id=e.transaction_id
    CROSS JOIN bounds b
    WHERE e.environment='Production' AND e.product_id LIKE 'mushiverse.coins.%'
      AND (e.purchase_date AT TIME ZONE 'Asia/Tokyo')::date BETWEEN b.today-29 AND b.today
  )
  SELECT jsonb_build_object(
    'activity_capture_enabled',(SELECT activity_enabled FROM mushiverse_product_metrics.settings WHERE singleton),
    'registered_accounts',(SELECT count(*) FROM auth.users WHERE deleted_at IS NULL),
    'today_jst',b.today,
    'opt_in_active_today',(SELECT count(*) FROM mushiverse_product_metrics.daily_activity a WHERE a.activity_day=b.today),
    'opt_in_active_7d',(SELECT count(DISTINCT a.user_id) FROM mushiverse_product_metrics.daily_activity a WHERE a.activity_day BETWEEN b.today-6 AND b.today),
    'opt_in_cohort_d1_eligible',(SELECT count(*) FROM cohort c WHERE c.joined+1 < b.today),
    'opt_in_cohort_d1_returned',(SELECT count(*) FROM cohort c WHERE c.joined+1 < b.today AND EXISTS (
      SELECT 1 FROM mushiverse_product_metrics.daily_activity a WHERE a.user_id=c.id AND a.activity_day=c.joined+1)),
    'opt_in_cohort_d7_eligible',(SELECT count(*) FROM cohort c WHERE c.joined+7 < b.today),
    'opt_in_cohort_d7_returned',(SELECT count(*) FROM cohort c WHERE c.joined+7 < b.today AND EXISTS (
      SELECT 1 FROM mushiverse_product_metrics.daily_activity a WHERE a.user_id=c.id AND a.activity_day=c.joined+7)),
    'production_30d',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.product_id) FROM (
      SELECT product_id,count(*) AS verified_purchases,count(*) FILTER(WHERE refunded) AS purchases_with_refund
      FROM production_since_period GROUP BY product_id
    ) t),'[]'::jsonb)
  ) FROM bounds b;
$summary$;

CREATE FUNCTION public.prune_mushiverse_activity()
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path='' AS $prune$
  WITH removed AS (
    DELETE FROM mushiverse_product_metrics.daily_activity
    WHERE activity_day < (now() AT TIME ZONE 'Asia/Tokyo')::date-34
    RETURNING 1
  ) SELECT count(*) FROM removed;
$prune$;
REVOKE ALL ON FUNCTION public.mushiverse_product_metrics_summary(), public.prune_mushiverse_activity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mushiverse_product_metrics_summary(), public.prune_mushiverse_activity() TO service_role;
