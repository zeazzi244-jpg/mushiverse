import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = readFileSync(new URL('../ios/App/App/MushiverseCoinStore.swift', import.meta.url), 'utf8');
const shop = readFileSync(new URL('../ios/App/App/MushiverseCoinShopView.swift', import.meta.url), 'utf8');

test('App Store build explains production fulfillment gate without misdiagnosing Sandbox', () => {
  assert.match(store, /static let purchasesEnabled = false/);
  assert.match(store, /Appleの商品価格は取得済みです。本番課金の安全確認が完了するまで/);
  assert.doesNotMatch(store, /Appleのテスト環境を確認できないため/);
  assert.match(shop, /現在は販売準備中です/);
});

test('Sandbox testing stays isolated and production remains disabled', () => {
  assert.match(store, /app\.environment == \.sandbox/);
  assert.match(store, /transaction\.environment == \.sandbox/);
  assert.match(store, /proof\.fulfillment == "sandbox_test_wallet"/);
  assert.match(store, /guard canOffer\(product\.id\)/);
});

test('international shop translates every current purchase status without changing Apple prices', () => {
  for(const [,message] of store.matchAll(/lastError = "([^"\n]+)"/g)) {
    assert.ok(shop.includes(`"${message}": "`),`missing English status: ${message}`);
  }
  const translations = new Map([...shop.matchAll(/^\s*"([^"\n]+)": (\[.*\]),$/gm)].map(([,key,values])=>[key,JSON.parse(values)]));
  for(const [,english] of shop.matchAll(/(?:Self\.localized\("[^"\n]+", |^\s*"[^"\n]+": )"([^"\n]+)"/gm)) {
    assert.equal(translations.get(english)?.length,6,`missing six localizations: ${english}`);
  }
  assert.equal(translations.get('Close')?.length,6);
  assert.match(shop,/Locale\.preferredLanguages\.first/);
  assert.match(shop,/Text\(product\.displayPrice\)/);
  assert.match(shop,/Sandbox test purchases do not affect your regular coin balance/);
  assert.match(shop,/\.disabled\(!available \|\| !store\.canPurchase\)/);
});

test('empty StoreKit recovery is scoped to this device and advises checking history before repurchasing', () => {
  const start = store.indexOf('func retryUnfinishedPurchases()');
  const recovery = store.slice(start,store.indexOf('func stop()',start));
  assert.match(recovery, /for await result in Transaction\.unfinished/);
  assert.match(recovery, /if !foundUnfinished \{\s*lastError = "この端末で再処理できる購入は見つかりませんでした。.*買い直さずAppleの購入履歴を確認してください。"/);
  assert.doesNotMatch(recovery, /\.purchase\(/);
  assert.match(shop, /No purchases to retry on this device\. If coins are missing, check your Apple purchase history instead of buying again\./);
});

test('partial-refund messaging uses the confirmed net amount and resolves its placeholder in all locales', () => {
  assert.match(store, /await transaction\.finish\(\)\s+guard isStarted, lifecycleGeneration == generation, !Task\.isCancelled else \{ return \}\s+lastError = nil\s+if receipt\.coins < packCoins \{\s+partialRefundCredit = receipt\.coins/);
  assert.match(store, /didSet \{ if partialRefundCredit != nil \{ partialRefundCredit = nil \} \}/);
  const template = 'After a partial refund, {coins} coins from this purchase were credited.';
  const translations = JSON.parse(shop.split('\n').find(line => line.includes(`"${template}":`)).trim().slice(template.length + 4, -1));
  assert.equal(translations.length, 6);
  for (const localized of translations) assert.equal(localized.split('{coins}').length, 2);
  assert.match(shop, /一部返金後、この購入分の\{coins\}コインが反映されました。/);
  assert.match(shop, /replacingOccurrences\(of: "\{coins\}", with: coins\.formatted\(\)\)/);
});

test('an empty storefront has no purchase rows and is distinct from an Apple load error', () => {
  const start=store.indexOf('func loadProducts()');
  const load=store.slice(start,store.indexOf('func purchase(',start));
  assert.match(load,/Product\.products\(for: Self\.productIDs\)/);
  assert.match(load,/\.filter \{ Self\.expectedType\(\$0\.id\) == \$0\.type \}/);
  assert.match(load,/guard !fetched\.isEmpty else \{\s*catalogState = \.empty\s*return/);
  assert.match(load,/catch \{[\s\S]*?products = \[\]\s*catalogState = \.failed/);
  const catalog=shop.slice(shop.indexOf('switch store.catalogState'),shop.indexOf('#if MUSHIVERSE_SANDBOX_REFUND_TEST'));
  const empty=catalog.slice(catalog.indexOf('case .empty:'),catalog.indexOf('case .failed:'));
  const failed=catalog.slice(catalog.indexOf('case .failed:'),catalog.indexOf('case .ready:'));
  assert.match(empty,/You can still use the free gacha/);
  assert.match(failed,/Could not load product information/);
  assert.doesNotMatch(empty+failed,/productRow|displayPrice|store\.purchase/);
  assert.match(catalog,/case \.ready:[\s\S]*?ForEach\(store\.products\.sorted/);
  assert.doesNotMatch(shop,/JPY|USD|¥160|\$0\.99/);
  assert.match(shop,/Reload Apple products/);
  assert.match(shop,/Check unfinished purchases/);
});

test('partial storefront catalogs preserve the separate Japanese owner pilot and server-approved SKU checks', () => {
  const load=store.split('func loadProducts()')[1].split('func purchase(')[0];
  assert.match(load,/catalogState = \.loading\s*products = \[\]/);
  assert.match(load,/let hasPilotPack = storefrontProductIDs\.contains\(Self\.sandboxProductID\)/);
  assert.doesNotMatch(load,/guard fetched\.contains/);
  assert.match(load,/sandboxPurchasesEnabled = hasPilotPack/);
  assert.match(load,/if hasPilotPack \{\s*available = .*owner_pilot_availability/);
  assert.match(load,/let generalProducts = .*intersection\(storefrontProductIDs\)/);
  assert.match(load,/generalProductionProducts = available \? \[\] : generalProducts/);
  assert.match(store,/storefront\.countryCode == "JPN"/);
  assert.match(store,/productionOffer\(product\.id, action: "production_checkout"\)/);
});
