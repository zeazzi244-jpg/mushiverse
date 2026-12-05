BEGIN;
INSERT INTO auth.users(id, created_at, raw_app_meta_data) VALUES
  ('86100000-0000-4000-8000-000000000001', now()-interval '10 days', '{}'),
  ('86100000-0000-4000-8000-000000000002', now()-interval '2 days', '{"minor":true}'),
  ('86100000-0000-4000-8000-000000000003', now()-interval '2 days', '{}');
DO $test$
BEGIN
  ASSERT NOT has_function_privilege('anon','public.record_mushiverse_activity_day()','EXECUTE');
  ASSERT NOT has_function_privilege('authenticated','public.mushiverse_product_metrics_summary()','EXECUTE');
  ASSERT NOT has_schema_privilege('authenticated','mushiverse_product_metrics','USAGE');
  PERFORM set_config('request.jwt.claim.sub','86100000-0000-4000-8000-000000000001',true);
  ASSERT NOT public.set_mushiverse_activity_consent(true);
  ASSERT NOT public.record_mushiverse_activity_day();
  ASSERT (public.mushiverse_activity_preferences()->>'available')::boolean IS FALSE;
  UPDATE mushiverse_product_metrics.settings SET activity_enabled=true,
    capture_since=(now() AT TIME ZONE 'Asia/Tokyo')::date-20;
  ASSERT public.set_mushiverse_activity_consent(true);
  ASSERT (public.mushiverse_activity_preferences()->>'allowed')::boolean;
  ASSERT public.record_mushiverse_activity_day();
  ASSERT public.record_mushiverse_activity_day();
  ASSERT (SELECT count(*) FROM mushiverse_product_metrics.daily_activity)=1;

  INSERT INTO mushiverse_product_metrics.daily_activity VALUES
    ('86100000-0000-4000-8000-000000000001',(now() AT TIME ZONE 'Asia/Tokyo')::date-10),
    ('86100000-0000-4000-8000-000000000001',(now() AT TIME ZONE 'Asia/Tokyo')::date-9),
    ('86100000-0000-4000-8000-000000000001',(now() AT TIME ZONE 'Asia/Tokyo')::date-3),
    ('86100000-0000-4000-8000-000000000001',(now() AT TIME ZONE 'Asia/Tokyo')::date-36);
  ASSERT (public.mushiverse_product_metrics_summary()->>'opt_in_cohort_d1_returned')::int=1;
  ASSERT (public.mushiverse_product_metrics_summary()->>'opt_in_cohort_d7_returned')::int=1;
  ASSERT public.prune_mushiverse_activity()=1;
  UPDATE mushiverse_product_metrics.settings SET activity_enabled=false;
  ASSERT public.set_mushiverse_activity_consent(false);
  ASSERT (public.mushiverse_activity_preferences()->>'allowed')::boolean IS FALSE;
  UPDATE mushiverse_product_metrics.settings SET activity_enabled=true;
  ASSERT NOT public.record_mushiverse_activity_day();
  ASSERT (SELECT count(*) FROM mushiverse_product_metrics.daily_activity)=0;

  PERFORM set_config('request.jwt.claim.sub','86100000-0000-4000-8000-000000000002',true);
  ASSERT NOT public.set_mushiverse_activity_consent(true);
  ASSERT NOT public.record_mushiverse_activity_day();

  PERFORM set_config('request.jwt.claim.sub','86100000-0000-4000-8000-000000000003',true);
  ASSERT public.set_mushiverse_activity_consent(true);
  ASSERT public.record_mushiverse_activity_day();
  DELETE FROM auth.users WHERE id='86100000-0000-4000-8000-000000000003';
  ASSERT (SELECT count(*) FROM mushiverse_product_metrics.daily_activity)=0;
  ASSERT (SELECT count(*) FROM mushiverse_product_metrics.activity_consent)=0;
END;
$test$;
ROLLBACK;
