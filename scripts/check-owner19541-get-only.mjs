// Independent exact 19541 GET-only probe. No upload, signing, assignment or invitation.
import {apple} from './restore-ios-signing.mjs';
import {all,verifyOwnerGroups} from './check-owner-testflight.mjs';
const ok=(v,m)=>{if(!v)throw Error(m)};
let stage='proof';
try{
 ok(process.env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&process.env.GITHUB_REF==='refs/heads/dev/rikuto2-owner19541-readonly-20261229'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.EXACT_OWNER_UPLOAD_PROOF==='true','PROOF_REQUIRED');
 const get=(path,method='GET')=>{ok(method==='GET','NON_GET_FORBIDDEN');return apple(path,'GET');};
 stage='general';
 const version=(await get('appStoreVersions/ad159757-29ff-4e8d-8d7e-cce53e4ab776?fields%5BappStoreVersions%5D=versionString%2Cplatform%2CappVersionState%2CreleaseType')).data;
 const general=(await get('appStoreVersions/ad159757-29ff-4e8d-8d7e-cce53e4ab776/relationships/build')).data;
 ok(version?.attributes?.versionString==='1.0.12'&&version.attributes.platform==='IOS'&&version.attributes.releaseType==='MANUAL'&&general?.id==='6ba8b716-93a0-42a6-bac2-5510e9f50866','GENERAL_ASSOCIATION_CHANGED');
 stage='build';
 const rows=await all('builds',{'filter[app]':'6826061606','filter[version]':'19541','fields[builds]':'version,processingState,buildAudienceType,expired'},get);
 ok(rows.length<=1,'AMBIGUOUS_BUILD');
 if(!rows.length){console.log(JSON.stringify({build:'19541',visible:false,writeCount:0}));process.exit(0);}
 const b=rows[0]; const state=b.attributes?.processingState,audience=b.attributes?.buildAudienceType;
 ok(b.attributes?.version==='19541','WRONG_BUILD');
 if(state!=='VALID'){console.log(JSON.stringify({build:'19541',visible:true,buildID:b.id,processingState:state,buildAudienceType:audience??null,writeCount:0}));process.exit(0);}
 ok(audience==='INTERNAL_ONLY'&&b.attributes.expired===false,'UNSAFE_AUDIENCE');
 console.log(JSON.stringify({build:'19541',visible:true,buildID:b.id,processingState:state,buildAudienceType:audience,assignmentVerified:false,writeCount:0}));
 stage='detail';
 const detail=(await get('builds/'+b.id+'/buildBetaDetail')).data?.attributes;
 stage='owner_groups';
 const {safe}=await verifyOwnerGroups(get);
 stage='assigned_groups';
 const allGroups=await all('apps/6826061606/betaGroups',{'fields[betaGroups]':'isInternalGroup,hasAccessToAllBuilds'},get);
 const groups=[];
 for(const g of allGroups){
   let membership;
   try{membership=await all('betaGroups/'+g.id+'/builds',{'fields[builds]':'version'},get);}
   catch(e){if(!/HTTP (403|404)$/.test(String(e?.message)))throw e;membership=await all('betaGroups/'+g.id+'/relationships/builds',{},get);}
   if(membership.some(x=>x.id===b.id)){ok(g.attributes?.isInternalGroup===true&&safe.includes(g.id),'UNSAFE_GROUP');groups.push(g);}
 }
 stage='general_attachment';
 const versions=await all('apps/6826061606/appStoreVersions',{'fields[appStoreVersions]':'versionString,platform'},get);
 for(const v of versions.filter(v=>v.attributes?.platform==='IOS'))ok((await get('appStoreVersions/'+v.id+'/relationships/build')).data?.id!==b.id,'UNEXPECTED_GENERAL_ATTACHMENT');
 stage='individual';
 const individual=await all('builds/'+b.id+'/relationships/individualTesters',{},get);
 ok(individual.length===0,'UNEXPECTED_INDIVIDUAL');
 console.log(JSON.stringify({build:'19541',visible:true,buildID:b.id,processingState:state,buildAudienceType:audience,internalBuildState:detail?.internalBuildState,externalBuildState:detail?.externalBuildState,ownerOnlyAssigned:groups.length===1,ownerOnlyGroupCount:groups.length,individualCount:individual.length,generalAttached:'19041',manual:true,noGeneralAttachment:true,writeCount:0}));
}catch(e){const code=String(e?.message??'').match(/HTTP (\d{3})$/);console.error('Exact owner read-only probe blocked at '+stage+': '+(code?'HTTP '+code[1]:/^[A-Z_]+$/.test(String(e?.message))?e.message:'API_OR_UNKNOWN'));process.exitCode=1}
