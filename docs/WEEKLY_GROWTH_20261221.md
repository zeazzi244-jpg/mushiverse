# MUSHIVERSE: weekly growth programme (2026-12-21)

Owner goal: monthly revenue above JPY 1,000,000. This is a target, not a forecast or assured profit. Track gross IAP receipts, refunds, platform deductions, operating costs and net proceeds separately. Illustrative arithmetic only: 10,000 monthly active players × 5% monthly purchasers × JPY 2,000 gross purchases/purchaser = JPY 1,000,000 gross before refunds, fees and costs.

Latest owner decision: 3-card battle (30-second rock-paper-scissors, visible HP and damage); retain saved legacy five-card data but do not prioritize it. 3D/HP battle development remains on its own review branch (PR #72). No automatic merges or App Store submission.

## Status and release gates

| Work | Status in this branch | Release criterion |
|---|---|---|
| Collection milestones | Implemented read-only 25/50/75/100% badges; legacy milestones and private titles retained. | Full web build/CI and iPhone UI checks. Never grant a coin, card, paid entitlement or public rank from device-derived progress. |
| Weekly boss | Existing challenge now has actual start/end date, opponent and scoped weekly best. | Verify entry, 3-card match, time boundary, owner switching. Additional event rewards not implemented. |
| LR exhibition | Existing Alba Seraph guide, verified stock, art and owner-certificate route are already present. | Review full-screen art/stock/serial UX with authenticated fixtures, never infer stock or owner identity. No new issuance. |
| Winter festival | Planned, not live: limited-time three-card CPU boss event and five new original winter-themed insect cards. | Approve original art and names; server-owned event schedule and claim ledger, one claim per account per milestone, UTC timestamps mapped to JST, no duplicate grants, no retroactive data changes. Free gameplay path, no purchase required. Do not show event as live until tests and approved activation. |
| 30 SR / 100 SSR pity | Not currently confirmed; no client countdown shown for an unsupported guarantee. | Design server-side transactional eligibility and per-draw counters; audit current free and paid routes and published odds; document whether guarantees mean SR-or-better & SSR-or-better, reset rules, carryover and LR behavior; test independent rare drop, 10-draw boundary, retry, concurrency, refunds, migration and backwards compatibility. Never change LR 3-card cap or 0.01% base odds without owner-approved contract. No production SQL/deploy in this PR. |

## Measurement (hypotheses, not measured results)

- Day 1 / Day 7 / Day 30 return: cohort of first active players, numerator active on the corresponding day, denominator cohort with sufficient observation time. Use only consented, aggregate telemetry, distinguish consent bias; no new user identifiers or unapproved tracking.
- Weekly boss: participants / active accounts; complete / start; repeat challenge rate; compare boss preview vs existing selection presentation; track false or duplicate rewards as a zero-tolerance guardrail.
- Collection: proportion of active players viewing catalogue, quarter attainment distribution, post-battle catalogue visits. Test badge summary vs existing view only.
- Winter event: free participation, completion ratio, server-verified grants, uninstalls if measurable. Test presentation only, not price, reward odds or eligibility.
- Gacha: cost and odds clarity, failure/double charge/refund rate, guarantee correctness, complaints. Compare counter designs only after guarantees actually work; identical rules for all eligible accounts. No claims that a countdown causes revenue uplift.
- Revenue: monthly paying accounts, unique purchase transactions, average gross receipts per payer, refunds and net proceeds. Report the current baseline before setting numerical growth targets. No additional spend or changes to production billing, user inventory, IAP, LR issuance or deployment without separate authorization.

Next: rebase/review against current battle development, run web/CI/iPhone checks, then implement isolated server-side pity and event claim regression tests before exposing either feature. Preserve existing card and coin data.

## Phase 2 progress (2026-12-21)

- Winter event implementation: the free "氷晶昆虫祭" challenge appears in the existing battle selector during the proposed recurring JST window of December 21–January 10. It uses three existing original frost-series opponents (霜玻璃グラディス, 霜玻璃アルケロン, 霜玻璃セクティラ) and a fixed three-card loan deck. The same encounter applies throughout the season. Only a private, account-scoped device score is saved; no coins, cards, XP, public rankings or paid entitlements. After expiration an in-flight match can finish but cannot save a seasonal score or start a new event match. Eight languages. This is the playable first stage, not the promised new limited cards or grant ledger. Those remain a later server-authoritative phase.
- LR exhibition: existing guide is now explicitly titled an exhibition in eight languages. Its native progress meter uses only verified aggregate issued/cap data and is hidden on unknown, offline, expired or wrong-account stock. No public serial ownership is inferred and no issuance or chances changed. Private owner-certificate navigation remains in place.
- Pity server: production definitions and service-only ACLs were inspected read-only. The actual database combines earned and purchased receipt histories; a shared per-user advisory lock and existing global LR inventory row already protect the original draw. The candidate SQL and fixture assertions are review-only, outside migrations, with a disposable-test guard, an OFF-by-default feature flag, private non-client-executable objects and explicit rollback. **Not executed on any database**, and not yet attached to the live RPCs. Read the integration plan under docs/prototypes.
- Local targeted regression: 60 tests passed across battle, event, collector, LR guide/stock, and reference pity. The previous PR head 5ed29b90 had two successful GitHub CI workflows; rerun/check on the new head. No iPhone physical device validation yet.
