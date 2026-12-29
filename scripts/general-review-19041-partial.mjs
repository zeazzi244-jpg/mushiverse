import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {APP,VERSION,BUILD,LOC,NOTES} from './submit-general-19041.mjs';
const SID='1a544437-3792-4e93-a401-0116fe2fb3b3';
const read=p=>apple(p,'GET');
const v=(await read('appStoreVersions/'+VERSION+'?fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CappStoreState%2CreleaseType')).data;
const link=(await read('appStoreVersions/'+VERSION+'/relationships/build')).data;
const subs=await all('apps/'+APP+'/reviewSubmissions',{'fields[reviewSubmissions]':'platform,state,submittedDate'},read);
const sub=(await read('reviewSubmissions/'+SID+'?fields%5BreviewSubmissions%5D=platform%2Cstate%2CsubmittedDate%2CappStoreVersionForReview')).data;
const items=await all('reviewSubmissions/'+SID+'/items',{'fields[reviewSubmissionItems]':'state,appStoreVersion'},read);
const loc=(await read('appStoreVersionLocalizations/'+LOC+'?fields%5BappStoreVersionLocalizations%5D=whatsNew')).data;
console.log(JSON.stringify({versionId:v.id,version:v.attributes.versionString,platform:v.attributes.platform,manual:v.attributes.releaseType==='MANUAL',versionState:v.attributes.appVersionState??v.attributes.appStoreState,attachedBuild:link?.id??null,expectedBuild:link?.id===BUILD,submissionId:sub.id,submissionState:sub.attributes.state,submissionPlatform:sub.attributes.platform,versionForReview:sub.relationships?.appStoreVersionForReview?.data?.id??null,items:items.map(x=>({id:x.id,state:x.attributes?.state??null,versionId:x.relationships?.appStoreVersion?.data?.id??null})),activeSubs:subs.filter(x=>x.attributes.state!=='COMPLETE').map(x=>({id:x.id,state:x.attributes.state,platform:x.attributes.platform})),notesMatch:loc.attributes.whatsNew===NOTES,writeCount:0}));

const q=await read('reviewSubmissions/'+SID+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200');
const subq=await read('reviewSubmissions/'+SID+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion');
console.log(JSON.stringify({exactIncluded:{data:q.data.map(x=>({id:x.id,type:x.type,state:x.attributes?.state,relationships:x.relationships??null})),included:q.included?.map(x=>({id:x.id,type:x.type,attributes:x.attributes}))??[],next:!!q.links?.next},submissionIncluded:{relationships:subq.data.relationships??null,included:subq.included?.map(x=>({id:x.id,type:x.type,attributes:x.attributes,relationships:x.relationships??null}))??[]},writeCount:0}));