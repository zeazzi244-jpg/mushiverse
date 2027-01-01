import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const APP='6826061606',BUNDLE='com.rikuto.mushiverse';
const get=async p=>{try{return await apple(p,'GET')}catch(e){console.error('GET failed endpoint '+p.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g,'[id]')+' '+(String(e.message).match(/HTTP \d{3}$/)?.[0]??'unknown'));throw e}},list=(p,q={})=>all(p,q,get),one=async p=>(await get(p)).data;
const ok=(v,m)=>{if(!v)throw Error(m)};
const fields=(type,...keys)=>({['fields['+type+']']:keys.join(',')});
try{
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/dev/rikuto2-general15-store-readonly-20270101'&&process.env.GITHUB_EVENT_NAME==='push','wrong ref');
 const apps=await list('apps',{'filter[bundleId]':BUNDLE,...fields('apps','bundleId')});ok(apps.length===1&&apps[0].id===APP,'app mismatch');
 const infos=await list('apps/'+APP+'/appInfos');
 const categoryRows=[];
 for(const info of infos){
  const rel={};
  for(const k of ['primaryCategory','primarySubcategoryOne','primarySubcategoryTwo','secondaryCategory']){
    let item;try{item=await one('appInfos/'+info.id+'/relationships/'+k)}catch(e){if(!/HTTP 404$/.test(String(e.message))||k==='primaryCategory')throw e;item=null}
    rel[k]=item?.id??null;
  }
  categoryRows.push({state:info.attributes?.appInfoState??info.attributes?.appStoreState??null,...rel});
 }
 const cats=await list('appCategories');const games=cats.find(c=>c.id==='GAMES');ok(games,'games category not found');
 const subs=await list('appCategories/'+games.id+'/subcategories');
 const target=subs.filter(c=>/CARD|STRATEGY/.test(c.id));ok(target.length===2,'category subtypes mismatch');
 const versions=await list('apps/'+APP+'/appStoreVersions',fields('appStoreVersions','platform','versionString','appStoreState','appVersionState','releaseType'));
 const ios=versions.filter(v=>v.attributes?.platform==='IOS');
 const curr=ios.filter(v=>v.attributes?.versionString==='1.0.14');ok(curr.length===1,'current version mismatch');
 const v15=ios.filter(v=>v.attributes?.versionString==='1.0.15');
 const media=[];
 for(const ver of [...curr,...v15]){
 const localizations=await list('appStoreVersions/'+ver.id+'/appStoreVersionLocalizations',fields('appStoreVersionLocalizations','locale'));
 for(const loc of localizations){
  const screenshots=await list('appStoreVersionLocalizations/'+loc.id+'/appScreenshotSets',fields('appScreenshotSets','screenshotDisplayType'));
  const previews=await list('appStoreVersionLocalizations/'+loc.id+'/appPreviewSets',fields('appPreviewSets','previewType'));
  const sc=[],pv=[];
  for(const set of screenshots){
   const assets=await list('appScreenshotSets/'+set.id+'/appScreenshots',fields('appScreenshots','assetDeliveryState','fileSize'));
   sc.push({display:set.attributes?.screenshotDisplayType,count:assets.length});
  }
  for(const set of previews){
   const assets=await list('appPreviewSets/'+set.id+'/appPreviews',fields('appPreviews','assetDeliveryState','fileSize'));
   pv.push({display:set.attributes?.previewType,count:assets.length});
  }
  media.push({version:ver.attributes.versionString,locale:loc.attributes.locale,screenshots:sc,previews:pv});
 }}
 const build=await one('appStoreVersions/'+curr[0].id+'/relationships/build');
 ok(build?.id==='bdaad45b-c8a0-4d23-8d7b-2320f9c54baa','live build mismatch');
 console.log(JSON.stringify({stage:'general15-store-preflight',liveVersion:'1.0.14',liveState:curr[0].attributes.appVersionState??curr[0].attributes.appStoreState,manual:curr[0].attributes.releaseType==='MANUAL',draft15:await Promise.all(v15.map(async x=>({state:x.attributes.appVersionState??x.attributes.appStoreState,manual:x.attributes.releaseType==='MANUAL',buildAttached:(await one('appStoreVersions/'+x.id+'/relationships/build'))!==null}))),categoryRows,targetPrimary:games.id,targetSubcategories:target.map(c=>c.id).sort(),media,writes:0}));
}catch(e){console.error('read-only status blocked: '+(String(e.message).match(/HTTP \d{3}$/)?.[0]??String(e.message).replace(/[^a-zA-Z0-9 ._-]/g,'').slice(0,80)));process.exitCode=1;}
