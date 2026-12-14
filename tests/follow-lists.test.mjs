import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src=readFileSync('js/follow-lists.js','utf8');
const window={};runInNewContext(src,{window});
const {read}=window.mushiverseFollowLists;
function backend(rows,people){
  const calls=[];
  const db={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},from(table){
    calls.push(['from',table]);
    return {
      select:key=>(calls.push(['select',key]),this),
      eq:(key,val)=>(calls.push(['eq',key,val]),this),
      order:key=>(calls.push(['order',key]),this),
      range:async(a,b)=>(calls.push(['range',a,b]),{data:rows}),
      in:async(key,ids)=>(calls.push(['in',key,...ids]),{data:people})
    };
  }};
  // Make all fluent methods return the query, just like the client.
  const from=db.from;
  db.from=function(table){
    const q=from(table);
    for(const name of ['select','eq','order']){const f=q[name];q[name]=(...args)=>{f(...args);return q;};}
    return q;
  };
  return {db,calls};
}
test('follower and following are separately scoped to the signed-in owner and return only public names',async()=>{
  for(const [kind,mine,other] of [['followers','followed_id','follower_id'],['following','follower_id','followed_id']]){
    const {db,calls}=backend([{[other]:'public-id'},{[other]:'blocked'},{[other]:'private-id'}],[{user_id:'public-id',display_name:'Public Beetle'},{user_id:'blocked',display_name:'Do not show'}]);
    const result=await read(db,'owner',kind,50,id=>id!=='blocked',()=>true);
    assert.equal(JSON.stringify(result),JSON.stringify({names:['Public Beetle',null],next:false}));
    assert.deepEqual(calls.find(c=>c[0]==='eq'),['eq',mine,'owner']);
    assert.deepEqual(calls.find(c=>c[0]==='range'),['range',50,100]);
    assert.deepEqual(calls.find(c=>c[0]==='in'),['in','user_id','public-id','private-id']);
  }
});
test('a guest, invalid direction and an account switch cannot return a former account list',async()=>{
  const {db,calls}=backend([{follower_id:'former'}],[]);
  assert.equal(await read(db,null,'followers',0,()=>true,()=>true),null);
  assert.equal(await read(db,'owner','posts',0,()=>true,()=>true),null);
  assert.equal(calls.length,0);
  let runs=0;
  assert.equal(await read(db,'owner','followers',0,()=>true,()=>++runs<3),null);
  assert.equal(calls.some(c=>c[0]==='range'),true);
  assert.equal(calls.some(c=>c[0]==='in'),false);
  assert.doesNotMatch(src,/\.(insert|delete|update|rpc)\(/);
});

test('no list queries are made if the auth backend is absent, signed out, mismatched, or unreachable',async()=>{
  for(const auth of [undefined,{data:{user:null}},{data:{user:{id:'different'}}},{error:new Error('offline')}]){
    const {db,calls}=backend([],[]);
    db.auth=auth===undefined?undefined:{getUser:async()=>auth};
    await assert.rejects(read(db,'owner','followers',0,()=>true,()=>true),/follow-list-unavailable/);
    assert.equal(calls.length,0);
  }
});
test('account switch while authenticating never issues a query',async()=>{
  const {db,calls}=backend([],[]);
  let finish, valid=true;
  db.auth.getUser=()=>new Promise(resolve=>{finish=resolve;});
  const result=read(db,'owner','following',0,()=>true,()=>valid);
  valid=false;
  finish({data:{user:{id:'owner'}}});
  assert.equal(await result,null);
  assert.equal(calls.length,0);
});

test('public profile counts preserve unavailable and restricted results without reading edges',async()=>{
  runInNewContext(readFileSync('js/public-follow-counts.js','utf8'),{window});
  const publicCounts=window.mushiversePublicFollowCounts;
  for(const response of [{error:{code:'42501'}},{data:[]},{data:[{followers:-1,following:0}]}]){
    assert.equal(await publicCounts({rpc:async()=>response},'public-profile'),null);
  }
  const row={followers:0,following:4};
  assert.deepEqual(await publicCounts({rpc:async()=>({data:[row]})},'public-profile'),row);
  const columns=[];
  const db={rpc:async()=>({error:{code:'PGRST202'}}),from:()=>({select(column,options){
    assert.equal(options.head,true);columns.push(column);
    return {eq:async(key,profile)=>({count:key===column&&profile==='legacy'?0:null})};
  }})};
  assert.equal((await publicCounts(db,'legacy')).following,0);
  assert.deepEqual(columns,['followed_id','follower_id']);
});
