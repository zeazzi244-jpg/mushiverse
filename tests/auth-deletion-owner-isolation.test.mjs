import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
const source=readFileSync(new URL('../js/account-deletion.js',import.meta.url),'utf8');
const c={window:{},document:{readyState:'loading',addEventListener(){}},crypto:webcrypto,TextEncoder,Uint8Array};
vm.createContext(c);vm.runInContext(source,c);
const {createFlow}=c.window.mushiverseAccountDeletion;
const A='synthetic-owner-A',B='synthetic-owner-B';
function fixture(){
  let uid=A,late,entered;
  const called=new Promise(resolve=>{entered=resolve});
  const map=new Map(),finished=[];
  const client={auth:{
    getUser:async()=>({data:{user:{id:uid,email:'synthetic@example.invalid'}}}),
    signInWithPassword:async()=>({data:{user:{id:uid}}}),
    getSession:async()=>({data:{session:uid?{user:{id:uid}}:null}})
  },functions:{invoke:async(_name,{body})=>{
    if(body.action==='status')return {data:{deleted:true}};
    entered();return await new Promise(resolve=>{late=()=>resolve({data:{deleted:true}})});
  }}};
  const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const flow=createFlow({client,store,randomUUID:()=> 'synthetic-receipt',onDeleted:async owner=>finished.push(owner)});
  return {flow,client,called,finish:()=>late(),switch:id=>{uid=id},map,finished};
}
test('late completion retains the originally verified deletion owner rather than current account',async()=>{
  const f=fixture();
  const pending=f.flow.remove({password:'synthetic',confirmation:'DELETE',expectedUserId:A});
  await f.called;f.switch(B);f.finish();
  await pending;
  assert.deepEqual(f.finished,[A]);
  assert.equal([...f.map.values()].includes(A),false);
  assert.equal([...f.map.values()].includes('synthetic'),false);
});
test('recovered receipt cannot authorize terminal cleanup of a newly signed-in account',async()=>{
  const f=fixture();
  const pending=f.flow.remove({password:'synthetic',confirmation:'DELETE',expectedUserId:A});
  await f.called;f.finish();await pending;
  f.switch(B);
  await assert.rejects(f.flow.check(),/account_changed/);
  assert.deepEqual(f.finished,[A]); // no call to actual cleanup on B
  f.switch(null);assert.equal(await f.flow.check(),true);
  assert.deepEqual(f.finished,[A,null]); // no active identity; native clear still checks storage
});
test('legacy unbound receipt is not used to clean a signed-in account',async()=>{
   const f=fixture();f.map.set('mushiverse-account-deletion-receipt-v21','old-receipt');
   f.switch(B);await assert.rejects(f.flow.check(),/account_changed/);
   assert.deepEqual(f.finished,[]);
});
