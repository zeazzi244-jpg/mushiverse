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
  await assignOwnerBuild('123',get,{sleep:async()=>{}});await assignOwnerBuild('123',get,{sleep:async()=>{}});
  assert.deepEqual(writes,['betaGroups/group/relationships/builds']);
});
test('a shared automatic group, expired build or unreadable audience prevents assignment',async()=>{
  for(const f of [fixture(true),fixture(false,true)]){
    await assert.rejects(assignOwnerBuild('123',f.get));assert.equal(f.writes.length,0);
  }
  await assert.rejects(verifyOwnerGroups(async()=>{throw Error('HTTP 403');}));
});

test('Apple 422 after one assignment write only succeeds when the owner-only relationship is subsequently verified',async()=>{
 const f=fixture();let reads=0;
 const get=async(path,method,data)=>{
  if(method==='POST'){await f.get(path,method,data);throw Error('HTTP 422');}
  if(path.startsWith('betaGroups/group/relationships/builds?')&&++reads===3)return {data:[]};
  return f.get(path,method,data);
 };
 assert.equal(await assignOwnerBuild('123',get,{sleep:async()=>{}}),true);assert.equal(f.writes.length,1);
});
test('unconfirmed relationship after 422 is never treated as successful or written twice',async()=>{
 const f=fixture();let writes=0;
 const get=async(path,method,data)=>{if(method==='POST'){writes++;throw Error('HTTP 422');}return f.get(path,method,data);};
 await assert.rejects(assignOwnerBuild('123',get,{sleep:async()=>{}}),/HTTP 422/);assert.equal(writes,1);
});
