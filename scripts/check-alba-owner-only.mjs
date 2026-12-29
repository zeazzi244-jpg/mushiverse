// Only GET operations. The previously authorized public submission remains attached to 19041.
import {apple,signingRefAllowed} from './restore-ios-signing.mjs';
import {all,verifyOwnerGroups} from './check-owner-testflight.mjs';
import {fileURLToPath} from 'node:url';
const APP='6826061606',TARGET='ad159757-29ff-4e8d-8d7e-cce53e4ab776',GENERAL='6ba8b716-93a0-42a6-bac2-5510e9f50866';
const ok=(v,m)=>{if(!v)throw Error(m)};
export async function checkAlbaOwner({get=apple,build,after=false,env=process.env}={}){
 ok(env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&env.GITHUB_REF==='refs/heads/dev/rikuto2-alba-owner-testflight-20261229'&&signingRefAllowed(env),'EXACT_MANUAL_OWNER_MODE_REQUIRED');
 ok(/^\d+$/.test(build??'')&&Number(build)>19041,'BAD_BUILD_NUMBER');
 const read=path=>get(path,'GET');
 const target=(await read('appStoreVersions/'+TARGET+'?fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType')).data;
 const link=(await read('appStoreVersions/'+TARGET+'/relationships/build')).data;
 ok(target.id===TARGET&&target.attributes?.versionString==='1.0.12'&&target.attributes.platform==='IOS'&&target.attributes.releaseType==='MANUAL'&&link?.id===GENERAL,'GENERAL_ASSOCIATION_CHANGED');
 const audience=await verifyOwnerGroups(read);
 const rows=await all('builds',{'filter[app]':APP,'filter[version]':build,'fields[builds]':'version,processingState,buildAudienceType,expired'},read);
 if(!after){ok(rows.length===0,'BUILD_ALREADY_PRESENT');return {build,unused:true,generalAttached:'19041',manual:true,writeCount:0};}
 ok(rows.length===1,'EXACT_BUILD_REQUIRED');
 const b=rows[0];ok(b.attributes.version===build&&b.attributes.processingState==='VALID'&&b.attributes.buildAudienceType==='INTERNAL_ONLY'&&b.attributes.expired===false,'UNSAFE_AUDIENCE');
 const detail=(await read('builds/'+b.id+'/buildBetaDetail')).data?.attributes;
 const groups=await all('apps/'+APP+'/betaGroups',{'fields[betaGroups]':'isInternalGroup,hasAccessToAllBuilds'},read);
 let count=0;
 for(const g of groups){
  let members;
  try{members=await all('betaGroups/'+g.id+'/builds',{'fields[builds]':'version'},read);}
  catch(e){if(!/HTTP (403|404)$/.test(String(e?.message)))throw e;members=await all('betaGroups/'+g.id+'/relationships/builds',{},read);}
  if(!members.some(x=>x.id===b.id))continue;
  ok(g.attributes?.isInternalGroup===true&&audience.safe.includes(g.id),'UNSAFE_GROUP');count++;
 }
 ok(count===1,'EXACT_OWNER_GROUP_REQUIRED');
 const individual=await all('builds/'+b.id+'/relationships/individualTesters',{},read);
 ok(individual.length===0,'UNEXPECTED_INDIVIDUAL');
 const vers=await all('apps/'+APP+'/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform'},read);
 for(const v of vers.filter(v=>v.attributes?.platform==='IOS'))ok((await read('appStoreVersions/'+v.id+'/relationships/build')).data?.id!==b.id,'UNEXPECTED_GENERAL_ATTACHMENT');
 ok(['IN_BETA_TESTING','READY_FOR_BETA_TESTING'].includes(detail?.internalBuildState)&&detail?.externalBuildState==='NOT_APPLICABLE','UNEXPECTED_TESTFLIGHT_STATE');
 return {build,buildID:b.id,processingState:'VALID',buildAudienceType:'INTERNAL_ONLY',ownerOnlyGroupCount:count,individualCount:0,internalBuildState:detail.internalBuildState,externalBuildState:detail.externalBuildState,generalAttached:'19041',manual:true,writeCount:0};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{const arg=process.argv[2];ok(['--before','--after'].includes(arg),'EXACT_CHECK_MODE_REQUIRED');console.log(JSON.stringify(await checkAlbaOwner({build:process.env.SIGNED_BUILD_NUMBER,after:arg==='--after'})));}
 catch(e){const m=String(e?.message??'');console.error(/^[A-Z_]+$/.test(m)?m:'Apple owner read-only preflight blocked');process.exitCode=1;}
}
