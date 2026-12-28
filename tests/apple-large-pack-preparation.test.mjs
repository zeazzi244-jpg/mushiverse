import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appleCoinPacks,plannedLargeAppleCoinPacks,isAppleCoinProduct,isSandboxAppleCoinProduct} from '../supabase/functions/_shared/apple-coin-transaction-policy.mjs';
test('large pack candidates stay outside all active product allowlists',()=>{
  assert.deepEqual(Object.values(appleCoinPacks).sort((a,b)=>a-b),[100,300,500,1200,2500,5500,12000]);
  assert.deepEqual(Object.values(plannedLargeAppleCoinPacks),[24000,48000]);
  for(const id of Object.keys(plannedLargeAppleCoinPacks)){
    assert.equal(isAppleCoinProduct(id),false);
    assert.equal(isSandboxAppleCoinProduct(id),false);
  }
});
test('prospective high-value transaction semantics use trusted account and quantity',async()=>{
  const source=readFileSync(new URL('../supabase/functions/_shared/apple-coin-transaction-policy.mjs',import.meta.url),'utf8');
  const mod=await import('data:text/javascript;base64,'+Buffer.from(source.replace('const LARGE_COIN_PACK_RELEASE_READY = false;','const LARGE_COIN_PACK_RELEASE_READY = true;')).toString('base64'));
  const token='10000000-0000-4000-8000-000000000001';
  for(const [productId,coins] of Object.entries(plannedLargeAppleCoinPacks)){
    const expected={productId,environment:'Production',transactionId:'1234',originalTransactionId:'1234',appAccountToken:token};
    const tx={...expected,bundleId:'com.rikuto.mushiverse',type:'Consumable',quantity:1,inAppOwnershipType:'PURCHASED',purchaseDate:Date.now()-1000,signedDate:Date.now()};
    assert.equal(mod.validateProductionAppleCoinTransaction(tx,expected).coins,coins);
    assert.throws(()=>mod.validateProductionAppleCoinTransaction({...tx,quantity:2},expected),/unsupported_quantity/);
    assert.throws(()=>mod.validateProductionAppleCoinTransaction({...tx,appAccountToken:'bad'},expected),/app_account_token_mismatch/);
    assert.throws(()=>mod.validateProductionAppleCoinTransaction({...tx,originalTransactionId:'1235'},expected),/consumable_transaction_chain_mismatch/);
    assert.throws(()=>mod.validateVerifiedAppleCoinTransaction({...tx,environment:'Sandbox'},{...expected,environment:'Sandbox'}),/product_mismatch/);
  }
});
