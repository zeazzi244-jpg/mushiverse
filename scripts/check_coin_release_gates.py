#!/usr/bin/env python3
"""Fail-closed release invariants; static checks do not replace device or Apple Sandbox tests."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
store = (root / "ios/App/App/MushiverseCoinStore.swift").read_text(encoding="utf-8")
shop = (root / "ios/App/App/MushiverseCoinShopView.swift").read_text(encoding="utf-8")
backend = (root / "supabase/functions/credit-apple-gacha-coins/index.ts").read_text(encoding="utf-8")

# The storefront renders StoreKit products dynamically. Check the ID/amount
# mapping and the sandbox checkout guard independently of which rows are visible.
expected = {f"mushiverse.coins.{n}": n for n in (100, 300, 500, 1200, 2500, 5500, 12000)}
catalog = store.partition("static let productionCoinAmounts = [")[2].partition("]")[0]
packs = re.findall(r'"(mushiverse[.]coins[.]\d+)": (\d+)', catalog.replace('sandboxProductID:', '"mushiverse.coins.100":'))
sandbox_load = store.partition('let hasPilotPack = storefrontProductIDs.contains(Self.sandboxProductID)')[2].partition('} else if app.environment == .production')[0]

checks = {
    "seven store product IDs match their coin amounts": len(packs) == len(expected)
        and {key: int(n) for key, n in packs} == expected
        and "ForEach(store.products.sorted" in shop
        and "if let coins = MushiverseCoinStore.productionCoinAmounts[product.id]" in shop
        and "productRow(product: product, coins: coins)" in shop,
    "purchase UI has release gate": "let available = store.canOffer(product.id)" in shop
        and ".disabled(!available || !store.canPurchase)" in shop
        and "guard canOffer(product.id)" in store
        and 'sandboxPurchasesEnabled && productID == Self.sandboxProductID' in store,
    "sandbox gate requires verified Apple app transaction": all(fragment in sandbox_load for fragment in (
        "let appResult = try? await AppTransaction.shared",
        "case .verified(let app) = appResult",
        'app.bundleID == "com.rikuto.mushiverse"',
        "if app.environment == .sandbox {",
        "sandboxPurchasesEnabled = hasPilotPack",
    )) and "transaction.environment == .sandbox" in store
        and [v for v in re.findall(r'\bsandboxPurchasesEnabled\s*=\s*([^\n]+)', store) if v != 'false'] == ['hasPilotPack'],
    "shop shows preparation notice": "現在は販売準備中です" in shop,
    "sandbox shop is limited to the submitted 100-coin product": 'sandboxPurchasesEnabled && productID == Self.sandboxProductID' in store
        and 'static let sandboxProductID = "mushiverse.coins.100"' in store
        and 'app.environment != .sandbox || product.id != Self.sandboxProductID {' in store
        and 'proof.productID == Self.sandboxProductID' in store
        and not any(label in shop for label in ('月額プレミアム', '冒険パス')),
    "unconditional purchase flag stays disabled": "static let purchasesEnabled = false" in store,
    "honor Apple payment restrictions": "AppStore.canMakePayments" in store,
    "purchase requires active shop": "guard isStarted, !Task.isCancelled" in store,
    "credit requests use signed transaction": "result.jwsRepresentation" in store,
    "credit endpoint restricted to HTTPS": 'creditEndpoint.scheme == "https"' in store,
    "transaction finished after server acknowledgment": store.index('proof.fulfillment == "sandbox_test_wallet"') < store.index("await transaction.finish()")
        and store.index("receipt.creditedOrPreviouslyCredited") < store.rindex("await transaction.finish()"),
    "unfinished purchase retries supported": "Transaction.unfinished" in store,
    "backend rejects unverified purchases": '"apple_transaction_verification_failed"' in backend,
    "backend writes only to the isolated Sandbox ledger": re.findall(r'\.rpc\("([^"]+)"', backend)
        == ["get_apple_sandbox_verifier_secret", "is_apple_sandbox_tester", "record_apple_sandbox_coin_credit"]
        and not re.search(r"gacha_coin_wallets|\.(insert|upsert|update|delete)\s*\(", backend),
    "backend requires authenticated user": ".auth.getUser()" in backend,
    "backend returns no-store": '"cache-control": "no-store"' in backend,
}

for name, ok in checks.items():
    print(f'{"PASS" if ok else "FAIL"}: {name}')
if not all(checks.values()):
    raise SystemExit("Release invariants failed")
print("Static checks passed. Live storefront availability and device behavior are not tested.")
