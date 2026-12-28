import test from 'node:test';
import assert from 'node:assert/strict';
import {complete48} from './complete-apple-48k-draft.mjs';
const ID24='6853069197',ID48='6853072561',V24='44bc7d51-8b13-4fd0-9859-9a5bf8735b1d',V48='version_48000';
const seven=[100,300,500,1200,2500,5500,12000];
function fixture({hasVersion=false,hasMetadata=false,ambiguous=false,wrongPrice=false}={}){
 const rows=[...seven.map((n,i)=>({id:String(i+1),attributes:{productId:'mushiverse.coins.'+n,inAppPurchaseType:'CONSUMABLE',state:'APPROVED'}})),...[ID24,ID48].map((id,i)=>({id,attributes:{productId:'mushiverse.coins.'+[24000,48000][i],inAppPurchaseType:'CONSUMABLE',state:'MISSING_METADATA'}}))];
 const version=id=>({id,attributes:{state:'PREPARE_FOR_SUBMISSION'}});
 const loc=n=>({id:'locale_'+n,attributes:{locale:'ja',name:n.toLocaleString('ja-JP')+'ムシコイン',description:n.toLocaleString('ja-JP')+'枚のムシコインです。'}});
 const versions=new Map([[ID24,[version(V24)]],[ID48,hasVersion||hasMetadata?[version(V48)]:[]]]);
 const locales=new Map([[V24,[loc(24000)]],[V48,hasMetadata?[loc(48000)]:[]]]);
 const writes=[];
 const point=(id,jpy)=>({id:'point_'+id+'_'+jpy,type:'inAppPurchasePricePoints',attributes:{customerPrice:String(jpy)},relationships:{territory:{data:{id:'JPN'}}}});
 function priceFor(id){return id===ID24?15000:id===ID48?(wrongPrice?29980:30000):160}
 const request=async(method,url,body)=>{
   const path=url.pathname;assert.equal(url.origin,'https://api.appstoreconnect.apple.com');
   if(method==='POST'){
      writes.push([path,body]);
      if(path==='/v1/inAppPurchaseVersions'){
        assert.equal(body.data.relationships.inAppPurchase.data.id,ID48);assert.equal(versions.get(ID48).length,0);
        versions.set(ID48,[version(V48)]);if(ambiguous)throw Error('ASC_HTTP_400');return {data:version(V48)};
      }
      if(path==='/v2/inAppPurchaseLocalizations'){
        assert.equal(body.data.relationships.version.data.id,V48);assert.equal(locales.get(V48).length,0);
        const l=loc(48000);assert.deepEqual(body.data.attributes,l.attributes);locales.set(V48,[l]);return {data:l};
      }
      assert.fail('unexpected POST');
   }
   assert.equal(method,'GET');
   if(path==='/v1/apps/6826061606')return {data:{id:'6826061606',attributes:{bundleId:'com.rikuto.mushiverse'}}};
   if(path.endsWith('/inAppPurchasesV2'))return {data:rows};
   if(path.endsWith('/appStoreVersions'))return {data:[{id:'appver',attributes:{versionString:'1.0.11',appStoreState:'WAITING_FOR_REVIEW'},relationships:{build:{data:{id:'build16841'}}}}],included:[{id:'build16841',type:'builds',attributes:{version:'16841'}}]};
   let m=path.match(/^\/v2\/inAppPurchases\/([0-9]+)(?:\/(.*))?$/);
   if(m){
     const [,id,sub]=m,old=Number(id)<100;
     if(sub==='inAppPurchaseAvailability'){if(!old)throw Error('ASC_HTTP_404');return {data:{id,attributes:{availableInNewTerritories:false}}};}
     if(sub==='iapPriceSchedule')return {data:{id,relationships:{baseTerritory:{data:{id:'JPN'}}}}};
     if(sub==='pricePoints')return {data:[point(id,15000),point(id,30000)],included:[{id:'JPN',type:'territories',attributes:{currency:'JPY'}}]};
     if(sub==='versions')return {data:versions.get(id)||[]};
     if(sub==='inAppPurchaseLocalizations')return {data:locales.get(id===ID24?V24:V48)||[]};
   }
   m=path.match(/^\/v1\/inAppPurchaseAvailabilities\/([0-9]+)\/availableTerritories$/);if(m)return {data:[{id:'JPN',attributes:{currency:'JPY'}}]};
   m=path.match(/^\/v1\/inAppPurchasePriceSchedules\/([0-9]+)\/(manualPrices|automaticPrices)$/);
   if(m){const [,id,c]=m;if(c==='automaticPrices')return {data:[]};const p=point(id,priceFor(id));return {data:[{id:'row_'+id,attributes:{startDate:null,endDate:null,manual:true},relationships:{territory:{data:{id:'JPN'}},inAppPurchasePricePoint:{data:{id:p.id}}}}],included:[p]};}
   m=path.match(/^\/v1\/inAppPurchaseVersions\/([A-Za-z0-9_-]+)\/localizations$/);if(m)return {data:locales.get(m[1])||[]};
   assert.fail('unexpected GET '+path);
 };
 return {request,writes};
}
const report=()=>{},delay=async()=>{};
test('dry-run zero writes; new version and Japanese metadata only on 48k',async()=>{
 const f=fixture();const base=await complete48(f.request,{report});assert.equal(f.writes.length,0);
 const r=await complete48(f.request,{write:true,expectedFingerprint:base.before,report,delay});assert.equal(r.postCount,2);assert.equal(f.writes.length,2);
});
test('already present version only gets localization, already complete no writes',async()=>{
 for(const hasMetadata of [false,true]){
 const f=fixture({hasVersion:true,hasMetadata});const base=await complete48(f.request,{report});
 const r=await complete48(f.request,{write:true,expectedFingerprint:base.before,report,delay});
 assert.equal(r.postCount,hasMetadata?0:1);
 }
});
test('ambiguous version response is resolved by GET; no duplicate POST',async()=>{
 const f=fixture({ambiguous:true});const base=await complete48(f.request,{report});
 const r=await complete48(f.request,{write:true,expectedFingerprint:base.before,report,delay});
 assert.equal(r.postCount,2);assert.equal(f.writes.filter(x=>x[0]==='/v1/inAppPurchaseVersions').length,1);
});
test('wrong exact price or missing baseline fails before any write',async()=>{
 const bad=fixture({wrongPrice:true});await assert.rejects(complete48(bad.request,{write:true,report,delay}));assert.equal(bad.writes.length,0);
 const f=fixture();await assert.rejects(complete48(f.request,{write:true,report,delay}));assert.equal(f.writes.length,0);
});
