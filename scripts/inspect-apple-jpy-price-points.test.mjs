import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectJpyPricePoints} from './inspect-apple-jpy-price-points.mjs';
const point=(price,i)=>({id:'p'+i,attributes:{customerPrice:String(price)},relationships:{territory:{data:{id:'JPN'}}}});
const expected=[100,300,500,1200,2500,5500,12000];
const other=(mode='ok')=>async url=>{
 if(url.pathname==='/v1/apps/6826061606')return {data:{id:'6826061606',attributes:{bundleId:'com.rikuto.mushiverse'}}};
 if(url.pathname.endsWith('/inAppPurchasesV2'))return {data:expected.map((n,i)=>({id:String(i+1),attributes:{productId:'mushiverse.coins.'+n,state:'APPROVED',inAppPurchaseType:'CONSUMABLE'}}))};
 assert.match(url.pathname,/\/v2\/inAppPurchases\/\d+\/pricePoints$/);
 assert.equal(url.searchParams.get('filter[territory]'),'JPN');
 return {data:[14000,15000,28000,32000].map(point),included:[{type:'territories',id:'JPN',attributes:{currency:mode==='currency'?'USD':'JPY'}}],...(mode==='redirect'?{links:{next:'https://example.invalid/v2/inAppPurchases/1/pricePoints'}}:{})};
};
test('reports only the seven approved reference products and exact/nearest common JPY points',async()=>{
 const result=await inspectJpyPricePoints(other());
 assert.equal(result.referenceProductCount,7);assert.equal(result.newProductsRegistered,0);
 assert.equal(result.candidates[0].exactAcrossAllSeven,true);
 assert.equal(result.candidates[1].exactAcrossAllSeven,false);
 assert.equal(result.candidates[1].nearestCommonLower,28000);
 assert.equal(result.candidates[1].nearestCommonHigher,32000);
});
test('rejects wrong currency and out-of-origin pagination',async()=>{
 await assert.rejects(inspectJpyPricePoints(other('currency')),/ASC_CURRENCY_MISMATCH/);
 await assert.rejects(inspectJpyPricePoints(other('redirect')),/ASC_URL_REJECTED/);
});
