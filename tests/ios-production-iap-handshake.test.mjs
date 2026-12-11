import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = readFileSync(new URL('../ios/App/App/MushiverseCoinStore.swift',import.meta.url),'utf8');
const nativePlugin = readFileSync(new URL('../ios/App/App/MushiverseBridgeViewController.swift',import.meta.url),'utf8');
const endpoint = readFileSync(new URL('../supabase/functions/settle-apple-production-coins/index.ts',import.meta.url),'utf8');

test('native Production transactions use dedicated settlement endpoint and do not accept Sandbox',()=>{
  assert.match(store, /static let purchasesEnabled = false/);
  assert.match(store, /transaction\.environment == \.production/);
  assert.match(store, /transaction\.environment == \.sandbox/);
  assert.match(store, /appendingPathComponent\("settle-apple-production-coins"\)/);
  assert.match(store, /settlementEndpoint = !isSandbox/);
  assert.match(store, /guard isSandbox \|\| transaction\.environment == \.production/);
  assert.match(store, /if isSandbox \{/);
  assert.match(store, /receipt\.creditedOrPreviouslyCredited, receipt\.ok/);
  assert.match(nativePlugin, /credit-apple-gacha-coins/);
});

test('StoreKit transaction is finished only for exact owner, product, original and Production credit',()=>{
  assert.match(store, /receipt\.verification == "production_signature_verified"/);
  assert.match(store, /receipt\.environment == "Production"/);
  assert.match(store, /receipt\.originalTransactionID == String\(transaction\.originalID\)/);
  assert.match(store, /receipt\.transactionID == String\(transaction\.id\)/);
  assert.match(store, /let packCoins = Self\.productionCoinAmounts\[transaction\.productID\]/);
  assert.match(store, /receipt\.coins == packCoins/);
  assert.match(store, /checkoutToken != nil && receipt\.packCoins == packCoins/);
  assert.match(store, /receipt\.coins > 0 && receipt\.coins < packCoins/);
  assert.match(store, /receipt\.creditedOrPreviouslyCredited/);
  assert.match(store, /await transaction\.finish\(\)/);
  assert.match(endpoint, /verification:"production_signature_verified"/);
  assert.match(endpoint, /original_transaction_id:verified\.originalTransactionId/);
  assert.match(endpoint, /coins:verified\.coins/);
});

test('failed server settlement leaves StoreKit transaction unfinished for retry',()=>{
  assert.match(store, /guard response\.statusCode == 200 else \{ throw PurchaseError\.serverRejected \}/);
  assert.match(store, /guard receipt\.creditedOrPreviouslyCredited,/);
  assert.match(store, /Transaction\.unfinished/);
  assert.ok(store.indexOf('receipt.creditedOrPreviouslyCredited') < store.lastIndexOf('await transaction.finish()'));
  assert.match(store, /購入の反映を確認できませんでした。未完了の購入を再確認してください。/);
});

test('native production payment requires current server availability before StoreKit',()=>{
  const purchase=store.slice(store.indexOf('func purchase('),store.indexOf('private func process('));
  assert.ok(purchase.indexOf('guard try await productionAvailable(product.id, action: action)') < purchase.indexOf('product.purchase(options:'));
  assert.match(purchase,/app\.environment == \.production/);
  assert.match(purchase,/guard try await appAccountToken\(\) == accountID/);
  assert.match(store,/availability\.productID == productID && availability\.coins == Self\.productionCoinAmounts\[productID\]/);
});

test('Settlement retries the same verified unfinished purchase once without charging again',()=>{
  const process=store.slice(store.indexOf('private func process('),store.indexOf('private func productionAvailable('));
  assert.match(process,/if response\.statusCode == 503 \|\| \(isSandbox && response\.statusCode == 422\)/);
  assert.match(process,/for await retryResult in Transaction\.unfinished/);
  assert.match(process,/case \.verified\(let retryTransaction\) = retryResult/);
  assert.match(process,/retryTransaction\.id == transaction\.id/);
  assert.match(process,/retryTransaction\.appAccountToken == signedToken/);
  assert.match(process,/retryTransaction\.environment == transaction\.environment/);
  assert.match(process,/signedTransaction: retryResult\.jwsRepresentation/);
  assert.match(process,/break\s*\}\s*\}/);
  assert.doesNotMatch(process,/product\.purchase\(/);
  assert.ok(process.indexOf('proof.creditedOrPreviouslyCredited') < process.indexOf('await transaction.finish()'));
});

test('settlement leaves time for upstream verification while ordinary requests remain bounded',()=>{
  const verifier=readFileSync(new URL('../supabase/functions/_shared/apple-production-coin-verifier.ts',import.meta.url),'utf8');
  const upstream=Number(verifier.match(/AbortSignal\.timeout\((\d+)\)/)?.[1]);
  const settlement=[...store.matchAll(/to: settlementEndpoint, token: token, timeout: (\d+)/g)].map(m=>Number(m[1]));
  assert.equal(settlement.length,2);
  assert.ok(settlement.every(seconds=>seconds*1000>upstream&&seconds<=60));
  assert.match(store,/timeout: TimeInterval = 20/);
  assert.match(store,/request\.timeoutInterval = timeout/);
});

test('owner pilot UI reads permission separately from one-time checkout', () => {
  assert.match(store, /action: "owner_pilot_availability"/);
  assert.match(store, /ownerCheckout \? "owner_pilot_checkout" : "production_availability"/);
  assert.match(store, /ownerPilotAvailable && productID == Self.sandboxProductID/);
  assert.match(store, /case \.userCancelled:[\s\S]*?購入をキャンセルしました/);
});

test('general products require an exclusive server reservation and use Apple price metadata', () => {
  const shop = readFileSync(new URL('../ios/App/App/MushiverseCoinShopView.swift',import.meta.url),'utf8');
  assert.match(shop, /product\.displayPrice/);
  assert.match(store, /generalProductionProducts\.contains\(productID\)/);
  assert.match(store, /let permit = try await productionOffer\(product.id, action: "production_checkout"\)/);
  assert.match(store, /appAccountToken\(checkoutToken \?\? accountID\)/);
  assert.match(store, /case \.userCancelled:[\s\S]*?cancelProductionCheckout\(checkoutToken\)/);
  assert.match(store, /signedToken != expectedAccount \? signedToken : nil/);
});

test('only durable evidence that StoreKit did not open survives for automatic cancellation', ()=>{
  const payment=store.slice(store.indexOf('func purchase('),store.indexOf('private func process('));
  assert.ok(payment.indexOf('try persistUnlaunchedCheckout') < payment.indexOf('"start_production_checkout"'));
  assert.ok(payment.indexOf('try FileManager.default.removeItem(at: journalURL)') < payment.indexOf('product.purchase(options:'));
  assert.match(store,/await reconcileUnlaunchedCheckouts\(generation: generation\)/);
  assert.match(store,/accountDirectory = directory.appendingPathComponent\(account.uuidString/);
  assert.match(store,/if await cancelProductionCheckout\(token\)/);
  assert.match(store,/options: \[\.atomic, \.completeFileProtectionUntilFirstUserAuthentication\]/);
});

test('only the app with net receipt support advertises the checkout capability', () => {
  assert.match(store, /request\["receipt_protocol"\] = "net-v1"/);
});

test('storefront refresh clears prior offers and rejects a stale purchase button', () => {
  const source = readFileSync('ios/App/App/MushiverseCoinStore.swift', 'utf8');
  const load = source.slice(source.indexOf('func loadProducts()'), source.indexOf('func purchase('));
  assert.match(load, /products = \[\][\s\S]*sandboxPurchasesEnabled = false[\s\S]*Product\.products/);
  const checkout = source.slice(source.indexOf('func purchase('), source.indexOf('let ownerCheckout ='));
  assert.match(checkout, /\$0\.displayPrice == product\.displayPrice/);
  assert.match(checkout, /\$0\.priceFormatStyle\.currencyCode == product\.priceFormatStyle\.currencyCode/);
});
