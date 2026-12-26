-- Read-only operator aggregate. No personal IDs, JWS, token or raw transaction
-- data are returned; this is not a settlement or an environment/status update.
-- Sandbox credit classification is ledger evidence, not a new Apple proof.
WITH pending AS (
  SELECT transaction_id, original_transaction_id, user_id, product_id
  FROM public.apple_purchase_claims
  WHERE status='pending' AND environment IS NULL
), classified AS (
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.gacha_coin_purchase_credits pc
      WHERE pc.transaction_id=p.transaction_id
    ) THEN 'production_credit_requires_review'
    WHEN EXISTS (
      SELECT 1 FROM public.apple_coin_checkout_authorizations a
      WHERE a.transaction_id=p.transaction_id AND a.started_at IS NOT NULL
    ) THEN 'production_permit_requires_review'
    WHEN p.product_id='mushiverse.coins.100'
      AND p.original_transaction_id=p.transaction_id
      AND EXISTS (
        SELECT 1 FROM public.apple_sandbox_coin_credits s
        WHERE s.transaction_id=p.transaction_id AND s.user_id=p.user_id
          AND s.coins=100 AND s.credited_at IS NOT NULL
      ) THEN 'matched_isolated_sandbox_credit'
    WHEN EXISTS (
      SELECT 1 FROM public.apple_sandbox_coin_credits s
      WHERE s.transaction_id=p.transaction_id
    ) THEN 'sandbox_credit_metadata_mismatch'
    ELSE 'unmatched_pending_claim'
    END AS classification
  FROM pending p
)
SELECT classification, count(*) AS claim_count
FROM classified GROUP BY classification ORDER BY classification;
