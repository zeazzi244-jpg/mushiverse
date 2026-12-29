import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {createHash} from 'node:crypto';
const APP='6826061606', BUILD='6ba8b716-93a0-42a6-bac2-5510e9f50866';
const read=p=>apple(p,'GET');const present=x=>typeof x==='string'&&x.trim().length>0;
const b=await all('builds',{'filter[app]':APP,'filter[version]':'19041','fields[builds]':'version,processingState,buildAudienceType,expired,usesNonExemptEncryption'},read);
if(b.length!==1||b[0].id!==BUILD||b[0].attributes.processingState!=='VALID'||b[0].attributes.buildAudienceType!=='APP_STORE_ELIGIBLE')throw Error('Exact general build unavailable.');
const p=(await read('builds/'+BUILD+'/preReleaseVersion')).data.attributes;
if(p.version!=='1.0.12'||p.platform!=='IOS')throw Error('Version mismatch.');
const rows=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform,appVersionState,appStoreState,releaseType,copyright,usesIdfa'},read);
const ios=rows.filter(x=>x.attributes.platform==='IOS');
const v=ios.filter(x=>x.attributes.versionString==='1.0.12'),old=ios.filter(x=>x.attributes.versionString==='1.0.11');
if(v.length>1||old.length!==1)throw Error('Version identity ambiguous.');
const versionFacts=[];
for(const row of ios){let relation=(await read('appStoreVersions/'+row.id+'/relationships/build')).data;versionFacts.push({id:row.id,version:row.attributes.versionString,state:row.attributes.appVersionState??row.attributes.appStoreState,releaseType:row.attributes.releaseType,build:relation?.id??null});}
const describe=async(row)=>{
 const a=row.attributes;const locs=await all('appStoreVersions/'+row.id+'/appStoreVersionLocalizations',{'fields[appStoreVersionLocalizations]':'locale,description,keywords,marketingUrl,promotionalText,supportUrl,whatsNew'},read);
 const localizations=[];
 for(const l of locs){
  const sets=await all('appStoreVersionLocalizations/'+l.id+'/appScreenshotSets',{'fields[appScreenshotSets]':'screenshotDisplayType'},read);
  const screenshotSets=[];
  for(const set of sets){const shots=await all('appScreenshotSets/'+set.id+'/appScreenshots',{'fields[appScreenshots]':'assetDeliveryState'},read);screenshotSets.push({type:set.attributes.screenshotDisplayType,count:shots.length,complete:shots.filter(q=>q.attributes?.assetDeliveryState?.state==='COMPLETE').length});}
  localizations.push({id:l.id,locale:l.attributes.locale,description:present(l.attributes.description),keywords:present(l.attributes.keywords),support:present(l.attributes.supportUrl),whatsNew:present(l.attributes.whatsNew),screenshotSets});
 }
 let contact=null;
 try{const d=(await read('appStoreVersions/'+row.id+'/appStoreReviewDetail?fields%5BappStoreReviewDetails%5D=contactFirstName%2CcontactLastName%2CcontactEmail%2CcontactPhone%2CdemoAccountRequired%2CdemoAccountName')).data;
 const at=d?.attributes??{};contact={id:d?.id??null,contactComplete:['contactFirstName','contactLastName','contactEmail','contactPhone'].every(k=>present(at[k])),demoRequired:at.demoAccountRequired??null,demoNamePresent:present(at.demoAccountName),dedicatedDemoMatches:present(at.demoAccountName)&&createHash('sha256').update(at.demoAccountName.trim().toLowerCase()).digest('hex')==='4a5cb76ff028e6153abb7117af56b2caa9b2e4b4f7e082320cebaaa51e857444'};}catch(e){if(!/HTTP 404$/.test(String(e?.message)))throw e;}
 return {id:row.id,version:a.versionString,copyrightPresent:present(a.copyright),usesIdfa:a.usesIdfa??null,localizations,review:contact};
};
const subs=await all('apps/'+APP+'/reviewSubmissions',{'fields[reviewSubmissions]':'platform,state,submittedDate'},read);
const reviewSubmissions=subs.filter(x=>x.attributes.platform==='IOS').map(x=>({id:x.id,state:x.attributes.state}));
console.log(JSON.stringify({build:'19041',usesNonExemptEncryption:b[0].attributes.usesNonExemptEncryption??null,versionFacts,old:await describe(old[0]),target:v.length?await describe(v[0]):null,reviewSubmissions,writeCount:0,passwordFieldRead:false}));
