import test from 'node:test';
import assert from 'node:assert/strict';
import {assignOwnerBuild,verifyOwnerGroups} from '../scripts/check-owner-testflight.mjs';

function fixture(extra=false, expired=false){
  const responses={
    apps:[{id:'6826061606',attributes:{bundleId:'com.rikuto.mushiverse'}}],
    users:[{id:'owner',attributes:{username:'owner@example.test',roles:['ACCOUNT_HOLDER']}}],
    'apps/6826061606/betaGroups':[{id:'group',attributes:{isInternalGroup:true,hasAccessToAllBuilds:true}}],
    'betaGroups/group/betaTesters':[{id:'member',attributes:{email:'owner@example.test'}}],
    builds:[{id:'build',attributes:{version:'123',processingState:'VALID',buildAudienceType:'INTERNAL_ONLY',expired}}],
    'betaGroups/group/relationships/builds':[]
  };
  if(extra)responses['betaGroups/group/betaTesters'].push({id:'second',attributes:{email:'other@example.test'}});
  const writes=[];
  const get=async(path,method,data)=>{
    const key=path.split('?')[0];
    if(key==='betaGroups/group/builds')throw Error('HTTP 403');
    assert.ok(Object.hasOwn(responses,key));
    if(method==='POST'){writes.push(key);responses[key].push(...data.data);return null;}
    return {data:responses[key]};
  };
  return {get,writes};
}
test('owner-only distribution confirms existing membership and assigns an eligible build once',async()=>{
  const {get,writes}=fixture();
  await verifyOwnerGroups(get);assert.equal(writes.length,0);
  await assignOwnerBuild('123',get);await assignOwnerBuild('123',get);
  assert.deepEqual(writes,['betaGroups/group/relationships/builds']);
});
test('a shared automatic group, expired build or unreadable audience prevents assignment',async()=>{
  for(const f of [fixture(true),fixture(false,true)]){
    await assert.rejects(assignOwnerBuild('123',f.get));assert.equal(f.writes.length,0);
  }
  await assert.rejects(verifyOwnerGroups(async()=>{throw Error('HTTP 403');}));
});
