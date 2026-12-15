import test from 'node:test';
import assert from 'node:assert/strict';
import {validateOwnerLane,REF,SOURCE,ONLY_FILES} from '../scripts/owner-internal-lane.mjs';
import {verifyOwnerGroups,assignOwnerBuild} from '../scripts/check-owner-testflight.mjs';
const head='1234567890abcdef1234567890abcdef12345678';
const env={GITHUB_REF:REF,GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,TESTFLIGHT_INTERNAL:'true',REVIEW_CANDIDATE:'false',SANDBOX_REFUND_INTERNAL:'false',NET_RECEIPT_INTERNAL:'true'};
test('one-time signing accepts only the exact reviewed parent, ref, internal mode and files',()=>{
  validateOwnerLane(env,SOURCE,head,ONLY_FILES,SOURCE);
  for(const [key,value] of [['GITHUB_REF','refs/heads/main'],['GITHUB_EVENT_NAME','workflow_dispatch'],['GITHUB_RUN_ATTEMPT','2'],['TESTFLIGHT_INTERNAL','false'],['REVIEW_CANDIDATE','true'],['GITHUB_SHA','other']]){
    assert.throws(()=>validateOwnerLane({...env,[key]:value},SOURCE,head,ONLY_FILES,SOURCE));
  }
  assert.throws(()=>validateOwnerLane(env,'another',head,ONLY_FILES,SOURCE));
  assert.throws(()=>validateOwnerLane(env,SOURCE,head,[...ONLY_FILES,'index.html'],SOURCE));
});
const group=(id,automatic=true,internal=true)=>({id,attributes:{hasAccessToAllBuilds:automatic,isInternalGroup:internal}});
const tester=(id,email)=>({id,attributes:{email,inviteType:'INTERNAL'}});
function mock({automaticMembers=[tester('owner','holder@example.invalid')],groups=[group('safe'),group('manual',false),group('external',false,false)],assigned=[],audience='INTERNAL_ONLY',forbidden=false}={}){
  const writes=[];
  let links=[...assigned];
  const get=async(path,method,data)=>{
    const endpoint=path.split('?')[0];
    if(method==='POST'){
      writes.push({endpoint,data});links.push(endpoint.split('/')[1]);return null;
    }
    if(endpoint==='apps')return {data:[{id:'6826061606',attributes:{bundleId:'com.rikuto.mushiverse'}}]};
    if(endpoint==='users')return {data:[{id:'holder',attributes:{username:'holder@example.invalid',roles:['ACCOUNT_HOLDER']}}]};
    if(endpoint==='apps/6826061606/betaGroups'){
      if(forbidden)throw Error('Apple GET betaGroups HTTP 403');
      return {data:groups};
    }
    if(endpoint==='betaGroups/safe/betaTesters')return{data:automaticMembers};
    if(endpoint==='betaGroups/manual/betaTesters')return{data:[tester('owner','holder@example.invalid'),tester('someone','other@example.invalid')]};
    if(endpoint==='builds')return{data:[{id:'build',attributes:{version:'12341',processingState:'VALID',buildAudienceType:audience,expired:false}}]};
    if(/^betaGroups\/(safe|manual)\/builds$/.test(endpoint))return{data:links.includes(endpoint.split('/')[1])?[{id:'build'}]:[]};
    throw Error('Unexpected API request');
  };
  return {get,writes};
}
test('preflight confirms account-holder-only automatic groups without modifying ASC',async()=>{
  const a=mock();assert.deepEqual(await verifyOwnerGroups(a.get),{safe:['safe'],target:'safe'});assert.equal(a.writes.length,0);
});
test('preflight blocks broad automatic distribution, missing owner group and unavailable read permission',async()=>{
  for(const m of [mock({automaticMembers:[tester('other','other@example.invalid')]}),mock({groups:[group('manual',false)]}),mock({forbidden:true})]){
    await assert.rejects(verifyOwnerGroups(m.get));assert.equal(m.writes.length,0);
  }
});
test('only Apple-confirmed internal builds may be assigned to the verified owner group',async()=>{
  const a=mock();assert.equal(await assignOwnerBuild('12341',a.get),true);assert.deepEqual(a.writes,[{endpoint:'betaGroups/safe/relationships/builds',data:{data:[{type:'builds',id:'build'}]}}]);
  const b=mock({assigned:['safe']});await assignOwnerBuild('12341',b.get);assert.equal(b.writes.length,0);
  for(const bad of [mock({assigned:['manual']}),mock({audience:'APP_STORE_ELIGIBLE'})]){await assert.rejects(assignOwnerBuild('12341',bad.get));assert.equal(bad.writes.length,0);}
});

