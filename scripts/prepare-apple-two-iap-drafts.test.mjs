import test from 'node:test';
import assert from 'node:assert/strict';
import {runDraftRegistration} from './prepare-apple-two-iap-drafts.mjs';
const packs=[100,300,500,1200,2500,5500,12000];
function fixture({existingDraft=false,wrongPoint=false,resume=false}={}) {
  const rows=packs.map((n,i)=>({id:String(i+1),attributes:{productId:'mushiverse.coins.'+n,inAppPurchaseType:'CONSUMABLE',state:'APPROVED'}}));
  if(existingDraft)rows.push({id:'80',attributes:{productId:'mushiverse.coins.24000',inAppPurchaseType:'CONSUMABLE',state:'MISSING_METADATA'}});
  const writes=[],draftPrices=new Map(),versions=new Map(),locales=new Map();
  if(resume){rows.push({id:'6853069197',attributes:{productId:'mushiverse.coins.24000',inAppPurchaseType:'CONSUMABLE',state:'MISSING_METADATA'}});draftPrices.set('6853069197',15000);versions.set('6853069197',{id:'44bc7d51-8b13-4fd0-9859-9a5bf8735b1d',attributes:{state:'PREPARE_FOR_SUBMISSION'}});}
  const point=(id,jpy)=>({id:'point_'+id+'_'+jpy,type:'inAppPurchasePricePoints',attributes:{customerPrice:String(jpy)},relationships:{territory:{data:{id:'JPN'}}}});
  const request=async(method,url,body)=>{
    assert.equal(url.origin,'https://api.appstoreconnect.apple.com');
    const path=url.pathname;
    if(method==='POST'){
      writes.push([path,body]);
      if(path==='/v2/inAppPurchases') {
        assert.equal(body.data.relationships.app.data.id,'6826061606');
        assert.ok(['mushiverse.coins.24000','mushiverse.coins.48000'].includes(body.data.attributes.productId));
        const p={id:String(100+rows.length),attributes:{...body.data.attributes,state:'MISSING_METADATA'}};
        rows.push(p);versions.set(p.id,{id:'version_'+p.id,attributes:{state:'PREPARE_FOR_SUBMISSION'}});return {data:p};
      }
      if(path==='/v1/inAppPurchasePriceSchedules'){
        const id=body.data.relationships.inAppPurchase.data.id;
        assert.ok(Number(id)>100);assert.equal(body.data.relationships.baseTerritory.data.id,'JPN');
        const pp=body.included[0].relationships.inAppPurchasePricePoint.data.id;
        assert.ok(pp.startsWith('point_'+id+'_'));
        draftPrices.set(id,Number(pp.split('_').at(-1)));
        return {data:{type:'inAppPurchasePriceSchedules',id}};
      }
      if(path==='/v1/inAppPurchaseVersions'){
        const id=body.data.relationships.inAppPurchase.data.id;assert.ok(Number(id)>100);
        const v={id:'version_'+id,attributes:{state:'PREPARE_FOR_SUBMISSION'}};
        versions.set(id,v);return {data:v};
      }
      if(path==='/v2/inAppPurchaseLocalizations'){
        const id=body.data.relationships.version.data.id;assert.ok(id==='44bc7d51-8b13-4fd0-9859-9a5bf8735b1d'||id.startsWith('version_10'));
        assert.equal(body.data.attributes.locale,'ja');
        const loc={id:'locale_'+id,attributes:body.data.attributes};locales.set(id,loc);return {data:loc};
      }
      assert.fail('unexpected POST');
    }
    assert.equal(method,'GET');
    if(path==='/v1/apps/6826061606')return {data:{id:'6826061606',attributes:{bundleId:'com.rikuto.mushiverse'}}};
    if(path.endsWith('/inAppPurchasesV2'))return {data:rows};
    if(path.endsWith('/appStoreVersions'))return {data:[{id:'appver',attributes:{versionString:'1.0.11',appStoreState:'WAITING_FOR_REVIEW'},relationships:{build:{data:{id:'build16841'}}}}],included:[{id:'build16841',type:'builds',attributes:{version:'16841'}}]};
    let m=path.match(/^\/v2\/inAppPurchases\/([0-9]+)(?:\/(.*))?$/);
    if(m){
      const [,id,sub]=m,isOld=Number(id)<100;
      if(!sub)return {data:rows.find(r=>r.id===id)};
      if(sub==='inAppPurchaseAvailability'){
        if(!isOld)throw Error('ASC_HTTP_404');
        return {data:{id,attributes:{availableInNewTerritories:false}}};
      }
      if(sub==='iapPriceSchedule'){
        if(!isOld&&!draftPrices.has(id))throw Error('ASC_HTTP_404');
        return {data:{id,relationships:{baseTerritory:{data:{id:'JPN'}}}}};
      }
      if(sub==='pricePoints')return {data:[point(id,15000),point(id,wrongPoint?29980:30000)],included:[{id:'JPN',type:'territories',attributes:{currency:'JPY'}}]};
      if(sub==='versions')return {data:versions.has(id)?[versions.get(id)]:[]};
      if(sub==='inAppPurchaseLocalizations')return {data:locales.has(id)?[locales.get(id)]:[]};
    }
    m=path.match(/^\/v1\/inAppPurchaseAvailabilities\/([0-9]+)\/availableTerritories$/);
    if(m)return {data:[{id:'JPN',attributes:{currency:'JPY'}}]};
    m=path.match(/^\/v1\/inAppPurchasePriceSchedules\/([0-9]+)\/(manualPrices|automaticPrices)$/);
    if(m){
      const [,id,category]=m;
      if(category==='automaticPrices')return {data:[]};
      const price=Number(id)<100?160:draftPrices.get(id),p=point(id,price);
      return {data:[{id:'row_'+id,attributes:{startDate:null,endDate:null,manual:true},relationships:{territory:{data:{id:'JPN'}},inAppPurchasePricePoint:{data:{id:p.id}}}}],included:[p]};
    }
    m=path.match(/^\/v1\/inAppPurchaseVersions\/([A-Za-z0-9_-]+)\/localizations$/);
    if(m)return {data:locales.has(m[1])?[locales.get(m[1])]:[]};
    assert.fail('unexpected GET '+path);
  };
  return {request,writes,rows};
}
const report=()=>{};
test('dry run performs no external write; approved live path writes only two new draft SKUs',async()=>{
  const dry=fixture();const r=await runDraftRegistration(dry.request,{report});
  assert.equal(dry.writes.length,0);
  const live=fixture();const result=await runDraftRegistration(live.request,{write:true,expectedFingerprint:r.baseline,report});
  assert.equal(result.postCount,6);assert.equal(live.writes.length,6);
  assert.equal(live.rows.length,9);
});
test('missing baseline, already existing candidate, or unavailable exact price rejects before POST',async()=>{
  for(const f of [fixture({existingDraft:true}),fixture({wrongPoint:true})]){
    await assert.rejects(runDraftRegistration(f.request,{report}));assert.equal(f.writes.length,0);
  }
  const f=fixture();await assert.rejects(runDraftRegistration(f.request,{write:true,report}),/ASC_EXPECTED_BASELINE_REQUIRED/);assert.equal(f.writes.length,0);
  const wrong=fixture();await assert.rejects(runDraftRegistration(wrong.request,{write:true,expectedFingerprint:{seven:'different'},report}),/ASC_BASELINE_CHANGED/);assert.equal(wrong.writes.length,0);
});
test('resume: never re-create the verified first draft or set its price twice',async()=>{
 const f=fixture({resume:true});const dry=await runDraftRegistration(f.request,{report,resume:true});assert.equal(f.writes.length,0);
 const result=await runDraftRegistration(f.request,{report,resume:true,write:true,expectedFingerprint:dry.baseline});
 assert.equal(result.postCount,4);
 assert.equal(f.writes.filter(x=>x[0]==='/v2/inAppPurchases').length,1);
 assert.equal(f.writes.filter(x=>x[0]==='/v1/inAppPurchasePriceSchedules').length,1);
 assert.equal(f.writes[0][0],'/v2/inAppPurchaseLocalizations');
});
