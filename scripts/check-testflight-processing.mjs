import {apple} from './restore-ios-signing.mjs';
const version=process.env.SIGNED_BUILD_NUMBER;
if(!version||!/^\d+$/.test(version))throw Error('Missing or invalid signed build number');
const apps=await apple('apps?filter%5BbundleId%5D=com.rikuto.mushiverse');
const appID=apps.data?.[0]?.id;
if(!appID)throw Error('App not found');
// Apple may accept a signed upload before its build API indexes the new build.
// Allow up to 15 minutes for indexing without relaxing internal-only audience checks.
for(let attempt=0;attempt<45;attempt++){
 const result=await apple('builds?filter%5Bapp%5D='+appID+'&filter%5Bversion%5D='+version+'&limit=10');
 const build=result.data?.find(item=>item.attributes?.version===version);
 if(build){
  const state=build.attributes.processingState;
  console.log(JSON.stringify({buildNumber:version,buildID:build.id,processingState:state}));
  if(state==='FAILED'||state==='INVALID')throw Error('Apple processing rejected this build');
  if(state==='VALID'){
   const audience=build.attributes.buildAudienceType;
   if(process.env.TESTFLIGHT_INTERNAL==='true' && audience!=='INTERNAL_ONLY')
    throw Error('Apple did not confirm the build is internal only');
   if(process.env.REVIEW_CANDIDATE==='true' && audience!=='APP_STORE_ELIGIBLE')
    throw Error('Apple did not confirm the build is App Store eligible');
   console.log(JSON.stringify({buildNumber:version,buildAudienceType:audience}));
   const detail=await apple('builds/'+build.id+'/buildBetaDetail');
   console.log(JSON.stringify({buildNumber:version,betaState:detail.data?.attributes,deviceInstallationVerified:false}));
   // This key may read builds/beta details while beta group listing is forbidden.
   // Report that permission boundary without misclassifying a VALID upload as failed.
   try {
    const groups=await apple('builds/'+build.id+'/betaGroups');
    console.log(JSON.stringify({assignedBetaGroups:groups.data?.map(g=>({id:g.id,isInternalGroup:g.attributes?.isInternalGroup}))}));
   } catch(e) {
    console.log(JSON.stringify({betaGroups:'not_verified',reason:e.message}));
   }
   process.exit(0);
  }
 }else console.log('Build '+version+' not yet visible in App Store Connect');
 await new Promise(resolve=>setTimeout(resolve,20000));
}
if(process.env.TESTFLIGHT_INTERNAL==='true' || process.env.REVIEW_CANDIDATE==='true')
 throw Error('Apple build audience confirmation pending after 15-minute observation window');
console.log('Upload submitted; processing still pending after observation window.');
