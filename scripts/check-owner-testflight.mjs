import {apple} from './restore-ios-signing.mjs';
import {fileURLToPath} from 'node:url';
const APP_ID='6826061606';
const BUNDLE='com.rikuto.mushiverse';
const validID=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id);
const address=s=>typeof s==='string'&&s.includes('@')?s.trim().toLowerCase():null;
export async function all(endpoint,query={},get=apple){
  let path=endpoint+'?'+new URLSearchParams({limit:'200',...query});
  const visited=new Set(),data=[];
  while(path){
    if(visited.has(path)||visited.size>=100)throw Error('Invalid ASC pagination.');
    visited.add(path);
    const result=await get(path);
    if(!Array.isArray(result?.data))throw Error('Incomplete ASC response.');
    data.push(...result.data);
    if(!result.links?.next)break;
    const u=new URL(result.links.next);
    if(u.origin!=='https://api.appstoreconnect.apple.com'||u.pathname!=='/v1/'+endpoint||u.username||u.password||u.hash)throw Error('Invalid ASC next page.');
    path=u.pathname.slice(4)+u.search;
  }
  if(data.some(x=>!validID(x.id)))throw Error('Invalid ASC resource ID.');
  return data;
}
export async function verifyOwnerGroups(get=apple){
  const apps=await all('apps',{'filter[bundleId]':BUNDLE,'fields[apps]':'bundleId'},get);
  if(apps.length!==1||apps[0].id!==APP_ID||apps[0].attributes?.bundleId!==BUNDLE)
    throw Error('Unexpected App Store Connect app.');
  const holders=(await all('users',{'fields[users]':'username,roles'},get)).filter(u=>u.attributes?.roles?.includes('ACCOUNT_HOLDER'));
  if(holders.length!==1||!address(holders[0].attributes?.username))throw Error('Account Holder could not be verified.');
  const holder=address(holders[0].attributes.username);
  const groups=await all('apps/'+APP_ID+'/betaGroups',{'fields[betaGroups]':'isInternalGroup,hasAccessToAllBuilds'},get);
  const safe=[];
  for(const g of groups){
    const at=g.attributes;
    if(typeof at?.isInternalGroup!=='boolean')throw Error('Unknown group audience.');
    if(!at.isInternalGroup)continue;
    if(typeof at.hasAccessToAllBuilds!=='boolean')throw Error('Unknown automatic distribution state.');
    const testers=await all('betaGroups/'+g.id+'/betaTesters',{'fields[betaTesters]':'email,inviteType'},get);
    const singleton=testers.length===1&&address(testers[0].attributes?.email)===holder;
    if(at.hasAccessToAllBuilds&&!singleton)throw Error('An automatic internal group is not Account Holder only.');
    if(singleton)safe.push({id:g.id,automatic:at.hasAccessToAllBuilds});
  }
  if(!safe.length)throw Error('No existing Account Holder-only internal tester group.');
  // No personal identifiers, group IDs or email addresses are printed.
  return {internal:groups.filter(g=>g.attributes.isInternalGroup).map(g=>g.id),safe:safe.map(x=>x.id),target:(safe.find(x=>x.automatic)||safe[0]).id};
}
export async function assignOwnerBuild(version,get=apple,{sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  if(!/^\d+$/.test(version??''))throw Error('Missing build identity.');
  const builds=await all('builds',{'filter[app]':APP_ID,'filter[version]':version,'fields[builds]':'version,processingState,buildAudienceType,expired'},get);
  const build=builds[0];
  if(builds.length!==1 || build.attributes?.version!==version || build.attributes.processingState!=='VALID' ||
     build.attributes.expired!==false || build.attributes.buildAudienceType!=='INTERNAL_ONLY')
    throw Error('Apple did not confirm an active internal-only build.');
  async function assignment(){
    const {internal,safe,target}=await verifyOwnerGroups(get);
    let assigned=false;
    for(const id of internal){
      let rows;
      try { rows=await all('betaGroups/'+id+'/builds',{'fields[builds]':'version'},get); }
      catch(e){
        if(!/HTTP (403|404)$/.test(String(e?.message)))throw e;
        rows=await all('betaGroups/'+id+'/relationships/builds',{},get);
      }
      if(!rows.some(b=>b.id===build.id))continue;
      if(!safe.includes(id))throw Error('Unexpected build group assignment.');
      assigned=true;
    }
    return {assigned,target};
  }
  // Processing can be VALID before automatic group membership is visible.
  // Read-only checks may retry briefly; unsafe/unverifiable audience still
  // fails closed. Never re-upload or issue a second assignment POST.
  const transient=e=>/HTTP (422|429|5[0-9]{2})$/.test(String(e?.message));
  async function readState(){
    for(let attempt=0;attempt<6;attempt++){
      try{return await assignment();}catch(e){if(!transient(e)||attempt===5)throw e;await sleep(10000);}
    }
  }
  let state=await readState();
  if(state.assigned)return true;
  // First give automatic membership time to appear, with the audience fully
  // re-verified on each read. This also prevents a duplicate link POST.
  await sleep(10000);state=await readState();if(state.assigned)return true;
  let postError=null;
  try{await get('betaGroups/'+state.target+'/relationships/builds','POST',{data:[{type:'builds',id:build.id}]});}
  catch(e){if(!transient(e))throw e;postError=e;}
  for(let attempt=0;attempt<6;attempt++){
    state=await readState();if(state.assigned)return true;
    if(attempt<5)await sleep(10000);
  }
  if(postError)throw postError;
  throw Error('Account Holder build assignment not confirmed.');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  try {
    if(process.argv[2]==='--assign') {
      await assignOwnerBuild(process.env.SIGNED_BUILD_NUMBER);
      console.log('Apple confirmed valid internal-only build assigned exclusively to Account Holder-only group(s).');
    } else {
      await verifyOwnerGroups();
      console.log('Existing Account Holder-only internal tester group verified; automatic internal groups cannot include anyone else.');
    }
  } catch(e) {
    // API paths may include resource IDs; display only authorized error category/status.
    const http=String(e?.message).match(/HTTP (\d{3})$/);
    console.error(http?'Owner-only preflight blocked by Apple HTTP '+http[1]:String(e?.message||'Owner-only verification failed.'));
    process.exitCode=1;
  }
}
