import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const read=p=>apple(p,'GET');
const LOCS=[['draft','e512e42d-b392-4aa3-a80e-6f0a18752c87'],['public','708743fd-4f6f-41bf-9034-f0f7a7f53dc1']];
const result=[];
for(const [label,id] of LOCS){
 const sets=await all('appStoreVersionLocalizations/'+id+'/appPreviewSets',{'fields[appPreviewSets]':'previewType,locale'},read);
 for(const set of sets){
  const previews=await all('appPreviewSets/'+set.id+'/appPreviews',{'fields[appPreviews]':'assetDeliveryState,videoDeliveryState,videoUrl,mimeType,fileSize'},read);
  result.push({label,loc:id,set:set.id,previewType:set.attributes.previewType,locale:set.attributes.locale,previews:previews.map(p=>({id:p.id,assetState:p.attributes?.assetDeliveryState?.state??null,assetCodes:p.attributes?.assetDeliveryState?.errors?.map(x=>x.code)??[],videoState:p.attributes?.videoDeliveryState?.state??null,videoCodes:p.attributes?.videoDeliveryState?.errors?.map(x=>x.code)??[],videoPresent:!!p.attributes?.videoUrl,mimeType:p.attributes?.mimeType??null,fileSize:p.attributes?.fileSize??null}))});
 }
}
console.log(JSON.stringify({result,writeCount:0}));
