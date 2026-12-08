import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {
  validateProductionAppleCoinTransaction,
  validateVerifiedAppleCoinTransaction
} from '../supabase/functions/_shared/apple-coin-transaction-policy.mjs';

const fixtures = new URL('./fixtures/storekit/',import.meta.url);
const pack = 'mushiverse.coins.100';
const cases = [
  ['Japan-100','JPN','ja_JP','160'],
  ['US-100','USA','en_US','0.99'],
  ['UK-empty','GBR','en_GB',null],
];

test('Xcode QA fixtures exercise two different price formats and a storefront without products',()=>{
  assert.equal(readdirSync(fixtures).length,cases.length);
  for(const [name,region,locale,price] of cases){
    const file=new URL(`Mushiverse-QA-${name}.storekit`,fixtures);
    const fixture=JSON.parse(readFileSync(file,'utf8'));
    assert.deepEqual(fixture.version,{major:3,minor:0});
    assert.equal(fixture.settings._storefront,region);
    assert.equal(fixture.settings._locale,locale);
    assert.equal(fixture.products.length,price===null?0:1);
    for(const product of fixture.products){
      assert.equal(product.displayPrice,price);
      assert.equal(product.productID,pack);
      assert.equal(product.type,'Consumable');
      assert.equal(product.familyShareable,false);
    }
    assert.deepEqual(fixture.subscriptionGroups,[]);
    assert.deepEqual(fixture.nonRenewingSubscriptions,[]);
    assert.equal(Object.hasOwn(fixture.settings,'_developerTeamID'),false);
    assert.equal(Object.hasOwn(fixture.settings,'_applicationInternalID'),false);
    assert.equal(existsSync(`www/${file.pathname.split('/').at(-1)}`),false);
  }
  const project=readFileSync(new URL('../ios/App/App.xcodeproj/project.pbxproj',import.meta.url),'utf8');
  assert.doesNotMatch(project,/Mushiverse-QA-|\.storekit/);
});

test('local Xcode transactions do not qualify for Sandbox or production credit',()=>{
  const snapshot={
    bundleId:'com.rikuto.mushiverse', environment:'Xcode',
    productId:pack, transactionId:'1234567', originalTransactionId:'1234567',
    appAccountToken:'123e4567-e89b-42d3-a456-426614174000',
    purchaseDate:1730000000000,signedDate:1730000001000,
    type:'Consumable',quantity:1,inAppOwnershipType:'PURCHASED',
    storefront:'USA',currency:'USD',price:990
  };
  assert.throws(()=>validateVerifiedAppleCoinTransaction(snapshot,{...snapshot,environment:'Sandbox'}),/environment_mismatch/);
  assert.throws(()=>validateProductionAppleCoinTransaction(snapshot,{...snapshot,environment:'Production'}),/environment_mismatch/);
  const native=readFileSync(new URL('../ios/App/App/MushiverseCoinStore.swift',import.meta.url),'utf8');
  assert.match(native,/guard isSandbox \|\| transaction\.environment == \.production else \{ return \}/);
  assert.ok(native.indexOf('guard isSandbox || transaction.environment == .production') < native.indexOf('let claimEndpoint'));
});

test('100 coins remain 100 across currencies, while identity and revocation checks still apply',()=>{
  for(const [storefront,currency,price] of [['JPN','JPY',160000],['USA','USD',990]]){
    const snapshot={
      bundleId:'com.rikuto.mushiverse',environment:'Sandbox',
      productId:pack,transactionId:'1234567',originalTransactionId:'1234567',
      appAccountToken:'123e4567-e89b-42d3-a456-426614174000',
      purchaseDate:1730000000000,signedDate:1730000001000,
      type:'Consumable',quantity:1,inAppOwnershipType:'PURCHASED',storefront,currency,price
    };
    assert.equal(validateVerifiedAppleCoinTransaction(snapshot,snapshot).coins,100);
    assert.throws(()=>validateVerifiedAppleCoinTransaction({...snapshot,appAccountToken:'123e4567-e89b-42d3-a456-426614174001'},snapshot),/app_account_token_mismatch/);
    assert.throws(()=>validateVerifiedAppleCoinTransaction({...snapshot,revocationDate:snapshot.signedDate},snapshot),/revoked/);
  }
});
