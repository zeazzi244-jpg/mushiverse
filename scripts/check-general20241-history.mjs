// Read-only history audit after exact 20241 pre-write rejection.
import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
const APP='6826061606',expected='bdaad45b-c8a0-4d23-8d7b-2320f9c54baa';
if(process.env.GITHUB_REPOSITORY!=='zeazzi244-jpg/mushiverse'||process.env.GITHUB_REF!=='refs/heads/dev/rikuto2-general-20241-review-history-readonly-20261231'||process.env.GITHUB_EVENT_NAME!=='push')throw Error('Invalid read-only guard');
const read=p=>apple(p,'GET'),data=async p=>(await read(p)).data,list=(p,q={})=>all(p,q,read),f=(t,...a)=>({['fields['+t+']']:a.join(',')});
const rows=(await list('apps/'+APP+'/reviewSubmissions',f('reviewSubmissions','platform','state','submittedDate'))).filter(s=>s.attributes.platform==='IOS');
const history=[];
for(const s of rows){
 const q=await read('reviewSubmissions/'+s.id+'/items?include=appStoreVersion&fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType&fields%5BreviewSubmissionItems%5D=state%2CappStoreVersion&limit=200');
 if(q.links?.next)throw Error('Incomplete items');
 history.push({id:s.id,state:s.attributes.state,items:q.data?.map(x=>({id:x.id,state:x.attributes?.state,version:x.relationships?.appStoreVersion?.data?.id??null})),versions:q.included?.map(x=>({id:x.id,version:x.attributes?.versionString,state:x.attributes?.appVersionState,releaseType:x.attributes?.releaseType}))??[]})
}
const v=(await list('apps/'+APP+'/appStoreVersions',f('appStoreVersions','versionString','platform','appVersionState','releaseType'))).filter(x=>x.attributes.platform==='IOS');
const builds=await list('builds',{'filter[app]':APP,'filter[version]':'20241',...f('builds','version','processingState','buildAudienceType','expired')});
if(builds.length!==1||builds[0].id!==expected||builds[0].attributes.processingState!=='VALID'||builds[0].attributes.buildAudienceType!=='APP_STORE_ELIGIBLE')throw Error('Candidate changed');
console.log(JSON.stringify({history,version14:v.filter(x=>x.attributes.versionString==='1.0.14').map(x=>({id:x.id,state:x.attributes.appVersionState,releaseType:x.attributes.releaseType})),build:expected,writes:0}));
