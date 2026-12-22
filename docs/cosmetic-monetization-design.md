# MUSHIVERSE cosmetic monetization design (draft, no production activation)

## Scope
Keep the existing seven Apple consumable coin products, coin ledger, purchase receipts, owned cards and LR issuance logic unchanged. Add cosmetic-only catalog items purchased using already-owned in-game coins. No new Apple product IDs, no real-money purchase path, no deployment, and no automatic general release.

## Catalog model
- item_id: stable unique ID, never reused
- type: insect_skin | card_frame | entrance_effect | finisher_effect | victory_effect
- target: universal or a specific insect/card family
- coin_price: nonnegative integer; server authoritative
- asset_version, preview_asset, localized_name, localized_description
- active, starts_at, ends_at, display_order
- All visual effects are optional; no attack, HP, speed, odds, cooldown, or matchmaking modifiers.

## Purchase transaction
1. Client previews item and displays coin price, balance, and cosmetic-only disclosure.
2. User explicitly confirms purchase; no automatic post-victory purchase prompts.
3. Authenticated server checks catalog eligibility, ownership, and available coin balance.
4. Single database transaction, with idempotency key unique per account: lock coin balance/ledger; debit once; grant entitlement once; record immutable audit receipt. Retry returns same result without another debit.
5. Reconcile wallet, entitlement and transaction history after timeout. Never trust client-submitted price, balance, or entitlement.
6. Equip/unequip separately and persist by account; purchased cosmetics remain available if removed from storefront.

## Migration and safety
- Inventory and coin balance must not be rewritten or reset.
- Existing IAP verification, refunds, duplicate protection and purchase history remain untouched.
- Keep cosmetic inventory in separate tables with per-user access controls and no client-side write authority for grants or debits.
- No release until tests cover double-tap, simultaneous requests, insufficient balance, refund-related reconciliation, network timeout, logout/login, restore, localization and accessibility.
- Do not modify ALBA SERAPH 0.01% rate, 3-card global cap, serials or existing rarity guarantees.
- Cosmetics may not masquerade as exclusive LR cards or suggest a gameplay advantage.
- Avoid loss-triggered, timed-pressure or misleading scarcity sales. Victory celebration may link to an optional shop, not interrupt gameplay.

## Suggested initial prices (proposal only; not enabled)
- Common card frame: 100 coins
- Premium card frame: 300 coins
- Entrance effect: 500 coins
- Victory effect: 500 coins
- Insect skin: 1200 coins
- Finisher effect: 1200 coins
Prices require economy simulation against free daily rewards, coin packs, and expected conversion before release.

## Rollout gates
1. Design review and asset rights check.
2. Implement isolated server catalog, transactional purchase and entitlement API on development branch.
3. Add UI preview and purchase confirmation behind a disabled-by-default feature flag.
4. Run regression tests including existing IAP and gacha flows.
5. Internal TestFlight only after explicit build authorization; no automatic public rollout.
