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
