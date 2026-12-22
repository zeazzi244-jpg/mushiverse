# MUSHIVERSE — ガチャ・スキン・演出販売 設計 v0.1

Status: design-only; no live pricing, grants, purchase endpoints or IAP settings changed.

## Non-negotiable invariants
- Preserve existing 7 Apple IAP coin SKUs, balances, card ownership, purchase history and refund reconciliation.
- LR ALBA SERAPH remains one card type, world cap 3, advertised probability 0.01%; cosmetics never mint LR cards or change odds.
- No automatic public rollout, paid purchase, test purchase, or changes to production coin balances.
- All cosmetics are noncompetitive: no attack, defense, speed, HP, matchmaking, drop-rate or cooldown advantage.
- Display explicit price, preview, ownership state and final confirmation before any spend. No deceptive countdowns or loss-triggered prompts.

## Catalog and sample prices (proposals, not live)
| Item | Type | Proposed coins |
|---|---|---:|
| Moss glow | beetle aura | 80 |
| Amber shell | beetle color/finish | 120 |
| Thunder strike | special-move VFX | 180 |
| Golden victory | victory VFX | 150 |
| Holographic frame | card border | 100 |

These are optional cosmetic entitlements, not consumable cards. Confirm actual economy and Apple policy before launch.

## UX
1. Battle victory -> show earned rewards and replay first; optional, dismissible “Customize” entry is secondary.
2. Catalog -> preview on player's owned insect; show clear cosmetic-only label and price.
3. Confirm -> server-authoritative atomic coin debit + entitlement grant; on insufficient balance offer cancel and optional shop link, never force purchase.
4. Equip -> owned-only cosmetic, per insect or profile as appropriate; defaults available for free.
5. Restore -> load entitlements from server after reinstall/device switch, without deducting coins.

## Backend implementation checklist
- Add versioned cosmetic_catalog (id, type, price_coins, asset_key, enabled) and user_cosmetic_entitlements (user_id, cosmetic_id, acquired_at, unique user/item).
- Server RPC verifies authenticated owner, catalog enabled, sufficient spendable balance and idempotency key. In one transaction: debit coins, insert entitlement, append immutable purchase ledger; reject duplicates and roll back on failure.
- Define refund and reversal handling for underlying coin purchases without deleting previously earned cards; require explicit policy for negative balances.
- RLS restricts entitlements to the authenticated user for reads; only trusted server path may grant. Do not expose service-role credentials.
- Add telemetry for preview, confirmation, purchase success/failure and equip; never log secrets.

## Required tests before enablement
- Existing coin and IAP regression tests pass.
- Duplicate taps, concurrent purchases, retry, timeout and insufficient funds cannot double-charge.
- Purchase succeeds once and remains owned after reinstall and account login.
- Cancel never spends; unauthorized user cannot grant or equip another user's cosmetic.
- Cosmetic loadout has zero gameplay-stat impact; LR inventory/cap and odds unchanged.
- Localization, accessibility, offline/error state and 2-insect deck compatibility checked.

## Rollout gates
1. Review existing wallet/ledger implementation and current tests.
2. Implement behind default-OFF feature flag on development branch.
3. Test against fixtures/sandbox only; no real coin changes.
4. Internal TestFlight approval, then separately authorize any production rollout.
