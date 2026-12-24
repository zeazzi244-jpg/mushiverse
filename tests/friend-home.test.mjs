import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync('js/friend-home.js','utf8'),{window});
const {read,change,state}=window.mushiverseFriends;
function fixture(edges=[]){
 const owner='owner',calls=[],writes=[];
 const db={auth:{getUser:async()=>({data:{user:{id:owner}}})},rpc:async(name,args)=>{
  calls.push([name,args.expected_owner,args.direction,args.page_offset]);
  const peers=edges.filter(([a,b])=>args.direction==='followers'?b===owner:a===owner).map(([a,b])=>a===owner?b:a);
  return {data:peers.slice(args.page_offset,args.page_offset+51).map(peer_id=>({peer_id,display_name:peer_id==='private'?null:peer_id.toUpperCase()}))};
 },from(table){assert.equal(table,'user_follows');return {
  insert:async(row)=>{assert.equal(row.follower_id,owner);writes.push(['insert',row.followed_id]);edges.push([row.follower_id,row.followed_id]);return {error:null};},
  delete:()=>({eq(k,v){assert.equal(k,'follower_id');assert.equal(v,owner);return {eq:async(k,peer)=>{assert.equal(k,'followed_id');writes.push(['delete',peer]);const i=edges.findIndex(([a,b])=>a===owner&&b===peer);if(i>=0)edges.splice(i,1);return {error:null};}};}})
 };}};
 return {db,calls,writes,edges};
}
const yes=()=>true,allowed=id=>id!=='blocked';
test('only reciprocal edges become friends; incoming/outgoing remain distinct and no automatic writes',async()=>{
 const f=fixture([['owner','mutual'],['mutual','owner'],['incoming','owner'],['owner','outgoing'],['blocked','owner'],['owner','blocked'],['private','owner']]);
 const r=await read(f.db,'owner',allowed,yes);
 assert.equal(JSON.stringify(r.friends),JSON.stringify([{id:'mutual',name:'MUTUAL'}]));
 assert.equal(r.incoming.length,2);assert.equal(r.incoming.find(x=>x.id==='private').name,null);
 assert.equal(r.outgoing.length,1);assert.equal(f.writes.length,0);
});
test('pending request requires other person to accept and all changes are own-edge scoped',async()=>{
 const f=fixture([['incoming','owner'],['owner','outgoing']]);
 assert.equal(await change(f.db,'owner','incoming','accept',allowed,yes),true);
 assert.equal(state(await read(f.db,'owner',allowed,yes),'incoming'),'friend');
 assert.equal(await change(f.db,'owner','new','request',allowed,yes),true);
 assert.equal(state(await read(f.db,'owner',allowed,yes),'new'),'outgoing');
 assert.equal(await change(f.db,'owner','new','accept',allowed,yes),false);
 assert.equal(await change(f.db,'owner','outgoing','cancel',allowed,yes),true);
 assert.equal(await change(f.db,'owner','incoming','remove',allowed,yes),true);
 assert.equal(state(await read(f.db,'owner',allowed,yes),'incoming'),'incoming');
 assert.deepEqual(f.writes,[['insert','incoming'],['insert','new'],['delete','outgoing'],['delete','incoming']]);
 assert.ok(f.edges.some(([a,b])=>a==='incoming'&&b==='owner'),'peer edge is preserved');
});
test('guest, blocked user, anonymous and account switch cannot issue or mutate requests',async()=>{
 const f=fixture([['incoming','owner']]);assert.equal(await read(f.db,null,allowed,yes),null);
 assert.equal(await change(f.db,'owner','blocked','request',allowed,yes),false);
 f.db.auth.getUser=async()=>({data:{user:{id:'owner',is_anonymous:true}}});
 assert.equal(await read(f.db,'owner',allowed,yes),null);assert.equal(f.calls.length,0);
 let resolve,valid=true;f.db.auth.getUser=()=>new Promise(r=>resolve=r);
 const p=change(f.db,'owner','incoming','accept',allowed,()=>valid);
 valid=false;resolve({data:{user:{id:'owner'}}});assert.equal(await p,false);assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);
});
test('paging computes all mutual edges without counting lookahead duplicates',async()=>{
 const f=fixture(Array.from({length:64},(_,i)=>[['owner','p'+i],['p'+i,'owner']]).flat());
 const r=await read(f.db,'owner',allowed,yes);assert.equal(r.friends.length,64);assert.equal(f.calls.length,4);
});
test('home notices and new friend entry are wired without reviving legacy follow feed',()=>{
 const html=readFileSync('index.html','utf8');
 assert.match(html,/src="js\/home-news\.js"/);assert.match(html,/src="js\/friend-home\.js"/);
 assert.match(html,/mushiverseFriends\?\.mount\(\)/);assert.doesNotMatch(html,/mushiverseFollowLists\?\.mount/);
 assert.match(html,/mushiverseFriends\?\.publicProfile/);
});
