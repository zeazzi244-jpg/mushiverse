# Apple coin checkout in iOS 1.0.4

Keep the 1.0.3 (8141) submission and its runtime configuration independent of this draft. No production application of this migration is needed for 8141 review.

## Verification

- Run `npm run test:release`, `python3 scripts/check_coin_release_gates.py`, and the unsigned iOS workflow for the exact draft commit.
- Run the owner pilot and general recovery SQL tests against an isolated database only. The general test covers seven product denominations, account and transaction binding, activated purchase exclusivity, recovery after sales pause, refunds before and after credit, and repeated or out-of-order reversals.
- In a controlled StoreKit test, verify product price and currency in both product list and purchase sheet, account switching, foreground/relaunch recovery and lost acknowledgement. The real App Store production path still needs a separate owner-only 100-coin proof.

## Rollout dependencies

1. Complete the 8141 owner-only purchase and verify exactly one signed Production credit of 100 coins for the configured account. Keep the owner's settled authorization as evidence, then disable the pilot. Leave general checkout off.
2. After the next-version tests are clear, deploy the Render verifier with verified outer refund notification type/date, apply the new Supabase migration, and deploy the claim, settlement, refund and paid-gacha-wallet Edge Functions. Confirm signed TEST delivery and auth boundaries with checkout still off.
3. Confirm distribution of the new client and validate prices and checkout for each pack in a no-charge environment before opening sales. Review the seven catalog entries and release gates before enabling them. A signed owner payment and a disabled pilot are required to issue general reservations.
4. To pause sales, disable new checkout. Keep the recovery API, authorization records and signed notification processing live. Do not disable those services or clear pending permits to make the storefront appear stopped.

## Recovery and refunds

An unstarted authorization can expire. Once started, a purchase may remain pending across devices until a signed transaction settles, or the device confirms that the sheet was cancelled or never opened. The account-scoped device journal can clear a reservation after relaunch only when it records that StoreKit never opened or explicitly reported cancellation. If the device dies after crossing that boundary and Apple has no transaction result, keep the slot blocked until operator reconciliation; do not initiate another payment just to clear it.

A verified refund blocks unpaid credit and retains the existing paid-spending hold for an already credited purchase. A later verified reversal clears only the corresponding hold. It never adds the purchase amount a second time or removes any unrelated hold. Older or repeated notifications cannot supersede the latest recorded disposition. Free coins, cards and posts are outside this operation.

## Signing preparation

- The existing archive workflow authorizes signing on `main` only. Keep that policy and credential references intact. While main is on hold, use its existing unsigned simulator job on the exact draft SHA.
- The existing no-new-cost route after the owner proof and authorization to merge is the manual `iOS signed archive` workflow on the approved main commit. Confirm the exact SHA and 1.0.4 version before dispatch, then verify the uploaded build number, Apple processing state and assignment to the existing internal TestFlight group. Keep App Review selection unchanged.
- If a signed 1.0.4 build is needed before merging, a separately approved signing route is required. A protected GitHub environment would need a branch allowlist, required independent review, and credentials accessible only to the approved job. Do not edit the active signing workflow to broaden access or expose, copy, or rotate the existing credentials as part of this draft. No existing Xcode Cloud workflow is configured.
- During a refund hold or sales pause, paid-draw recovery retrieves an existing receipt by authenticated owner and draw ID. A missing receipt keeps the pending identifier and never starts a draw.
