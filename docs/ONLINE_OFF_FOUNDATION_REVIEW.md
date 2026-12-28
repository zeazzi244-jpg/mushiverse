# Online production-shaped foundation — review only

**No production migration has been applied. No feature gate has been enabled.** 
Base application: `8c7b0e8f1ecf3fa9b5cf847707a4c9b3c21cb55d` (isolated integrated V5 + online custom passphrase). 

## Production metadata read-only comparison (2026-12-28)

- Required Supabase roles `anon`, `authenticated`, `service_role`; `auth.uid()` and `auth.jwt()` exist. `auth.users` has `id`, `email_confirmed_at`, `is_anonymous`, `raw_app_meta_data`, `banned_until`. Aggregate: 8 accounts, 6 confirmed, no anonymous accounts, zero friends-eligible `app_metadata` flags, zero currently banned. No account identities read.
- Existing `public.user_follows` has one row. No private/duel/ranked/social online candidate tables or 22 target RPC names; no old `pvp_matches/pvp_rounds` or old PVP RPCs. No follow data should be moved or deleted.
- Production `gacha_earned_draws` / `gacha_paid_draws` have `user_id uuid`, `results jsonb`, `draw_id`, count/cost/time fields. Read-only array result aggregate: 4,216 receipt entries, all numeric IDs. Exactly 4,215 entries cover IDs 1–100 (100 distinct) with N/R/SR/SSR; one ID101 entry is LR. No authoritative server receipt IDs 102–400. Existing `mushiverse_onboarding.partners` has owner/card_id/stage/granted_at, zero records at check. Existing referral system uses `mushiverse_referral` and is independent.
- **All-400 authoritative ownership remains blocked by missing receipts for other 299 species.** No collection summary or device-local record proves ownership. ID101 LR has separate serial/rarity rules; do not silently admit it to the existing N–SSR engine. Existing classic 1–100 and confirmed server starter IDs (001–040) only. To expand requires an approved trustworthy server issuance/backfill source, historic provenance, catalogue mapping, combat rules, and new tests. Do not import user-submitted local inventories, fabricate receipt rows, or update gacha outcomes.

## Candidate DDL and deployment boundaries

`supabase/candidates/online_foundation_off_production_v1.sql` is the review-only consolidated SQL with one transaction; **not in automatic migrations**. Ten previously tested candidate files comprise the dependency order: mutual friends, friend duel, private phase1/phase2/custom passphrase, ranked foundation/combat/access/privacy, then social. This excludes the disposable fixture bootstrap and all old public PVP migrations. Production lacks those old PVP tables; legacy guard references and legacy count terms are deliberately removed, so no random/legacy mode is installed. Existing functions are not replaced; preflight fails if candidate schemas or RPC names exist. Full bundle source is retained for diff review. Malformed receipt arrays fail closed instead of crashing the lookup.

- New private schemas only: `mushiverse_friends`, `mushiverse_friend_duel`, `mushiverse_online_v2`, `mushiverse_ranked_v2`, `mushiverse_social_v2`. 28 new tables, all RLS, default-deny to caller roles. Empty data except two rollout/config singleton rows and one private random passphrase pepper row. No users, profiles, cards, coins, follows, IAP or purchase/referral data seeded.
- 22 new public RPC definitions, all EXECUTE revoked from PUBLIC, anon, authenticated, service_role before commit. No exposed caller access even if old app attempts request. Internal tables/schema/functions/sequence privileges revoked; preflight and end assertions reject unsafe cases. No production feature gates or auth metadata are changed.
- Private/ranked/combat/passphrase flags false; social and referral payout functions hard false. **Do not enable old social v2 referral path as a substitute for the existing separate referral system.** Its isolated empty reservation ledger exists only to keep verified social schema compatibility; public qualification/submit APIs are denied. Any later social rollout needs reconcile old/new friend-block enforcement, referral integration, secure deletion policy, and separate review.
- No Edge deployment, publication, realtime configuration, signing, iOS distribution or application release. Existing `user_follows` data, auth objects and all production tables untouched. Transaction lock timeout three seconds/statement timeout two minutes; apply only after explicit approval. A failure rolls back. Replay after successful application intentionally aborts preflight. Do not use test fixture files on production.

## Exact requested next approval scope

1. After all isolation CI passes, obtain explicit approval only to apply this **OFF DDL candidate (5 new schemas, 28 new tables, 22 disabled RPCs and internal functions/constraints/indices)**. Recheck current production metadata, verify candidate name collision absence and protected table full-row aggregate fingerprints only; perform transaction and recheck empty tables, RLS/default deny, all roles denied, all flags false, existing protected fingerprints unchanged, and advisors. Do not approve/apply any activation, authentication metadata change, legacy mode, Edge or public deployment in the same step.
2. Separate approvals for reviewed grants/Edges/token policy, owner-only pilot flags (never enable real users blindly), real 2-iPhone verification, performance/rate-limit and realtime implementation (current candidate is polling; no publication). Real users should not be admitted until server-owned 400 policy and verified card subset UX are clearly agreed. No automatic prize, IAP, balance, or referral payout.
3. A separately approved migration/feature activation must be reviewed with matching app build and physical devices. The existing app's amount of collected cards is not a server ledger.

## Verified isolation results

- Candidate source commit `dd27e2b14f383bc49eab2317788439b2b02a2326`, SQL Git blob `0f019cf874faaece96ec3900f637e60f4fa277fb` (identical in this documentation correction).
- [OFF bundle + independent PG15 private/ranked/social browsers](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52258924187): 3/3 jobs PASS. Each proves permissions OFF and RLS, replay abort, ten protected fixture fingerprints unchanged before and after; classic/starter proof, invalid/LR/local-only rejection. Test-only grants applied solely inside disposable CI before actual browser flows.
- [Full release](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52258923933): 991/991, failures/cancel/skips 0; 400 card job PASS. Full mobile browser regression underway.

## Test plan

`.github/workflows/online-foundation-off-isolated.yml` creates a disposable real PostgreSQL 15 database with only matching auth helpers/shape and test-only generated synthetic users/receipts/asset fingerprints. Applies the candidate, checks OFF/RLS/grants/no legacy/no seeds, protects ten existing fixture fingerprints, confirms classic/partner ownership and rejects forged/LR/local-only/invalid receipt entries, deliberately verifies replay rejects, then grants callers **in fixture only** to run the unchanged private/ranked/social real two-mobile browser matrix. Full integrated release regression remains unchanged.
