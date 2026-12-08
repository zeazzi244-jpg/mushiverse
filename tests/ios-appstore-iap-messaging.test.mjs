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
