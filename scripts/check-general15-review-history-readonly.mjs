import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const APP='6826061606',V='7c784c78-d7ac-40da-8049-9ac34e3850c2',B='561170d6-174c-4f9d-8218-e679fbd7c419';
const get=p=>apple(p,'GET'),data=async p=>(await get(p)).data,list=(p,q={})=>all(p,q,get);
const f=(type,...cols)=>({['fields['+type+']']:cols.join(',')});
try{
 if(process.env.GITHUB_REPOSITORY!=='zeazzi244-jpg/mushiverse'||process.env.GITHUB_REF!=='refs/heads/dev/rikuto2-general15-review-history-readonly-20270101')throw Error('WRONG_REF');
 let rows=(await list('apps/'+APP+'/reviewSubmissions',f('reviewSubmissions','platform','state','submittedDate'))).filter(s=>s.attributes.platform==='IOS');
 const submitted=[];
 for(const row of rows){
  let detail=await data('reviewSubmissions/'+row.id+'?include=appStoreVersionForReview%2Citems&fields%5BreviewSubmissions%5D=platform%2Cstate%2CappStoreVersionForReview%2Citems&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion');
  submitted.push({id:row.id,state:row.attributes.state,version:detail.relationships?.appStoreVersionForReview?.data?.id??null,items:detail.relationships?.items?.data?.map(x=>x.id)??[]});
 }
 const d=await data('appStoreVersions/'+V+'?fields%5BappStoreVersions%5D=versionString%2CappVersionState%2CappStoreState%2CreleaseType');
 const attached=await data('appStoreVersions/'+V+'/relationships/build');
 const b=await data('builds/'+B+'?fields%5Bbuilds%5D=version%2CprocessingState%2CbuildAudienceType');
 console.log(JSON.stringify({stage:'review-history-readonly',submitted,draft:{state:d.attributes.appVersionState??d.attributes.appStoreState,manual:d.attributes.releaseType==='MANUAL',build:attached?.id??null},candidate:{version:b.attributes.version,state:b.attributes.processingState,audience:b.attributes.buildAudienceType},writes:0}));
}catch(e){console.error('History audit blocked: '+(String(e.message).match(/HTTP \d{3}$/)?.[0]??'UNKNOWN'));process.exitCode=1}
