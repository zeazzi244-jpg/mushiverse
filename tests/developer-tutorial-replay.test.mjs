import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedReplayOwner,authorizedDeveloperReplay,developerReplayActive,tutorialCardInfo} from '../js/developer-tutorial-replay.mjs';
const owner='verified-owner';
const trusted={id:owner,is_anonymous:false,email_confirmed_at:'2026-01-01',app_metadata:{mushiverse_developer_tutorial_replay:true}};
const response=(user,error=null)=>({auth:{getUser:async()=>({data:{user},error})}});
test('developer replay requires fresh server verified app_metadata, not email or local metadata',async()=>{
 assert.equal(await verifiedReplayOwner(response(trusted),owner,()=>owner),true);
 for(const user of [
  {...trusted,id:'other'},
  {...trusted,app_metadata:{},user_metadata:trusted.app_metadata,email:'developer@example.test'},
  {...trusted,app_metadata:{mushiverse_developer_tutorial_replay:'true'}},
  {...trusted,is_anonymous:true},
  {...trusted,email_confirmed_at:null},
  null
 ])assert.equal(await verifiedReplayOwner(response(user),owner,()=>owner),false);
 assert.equal(await verifiedReplayOwner(response(trusted,Error('offline')),owner,()=>owner),false);
 assert.equal(await verifiedReplayOwner({auth:{getSession:async()=>trusted}},owner,()=>owner),false);
 assert.equal(await verifiedReplayOwner({auth:{getUser:()=>Promise.reject(Error('offline'))}},owner,()=>owner),false);
 assert.equal(await verifiedReplayOwner(response(trusted),owner,()=>null),false);
});
test('a late owner response cannot authorize a different active account',async()=>{
 let current=owner,resolve;
 const pending=verifiedReplayOwner({auth:{getUser:()=>new Promise(done=>resolve=done)}},owner,()=>current);
 current='other';resolve({data:{user:trusted},error:null});
 assert.equal(await pending,false);
});
test('a fabricated replay ticket never authorizes an account',()=>{
 assert.equal(developerReplayActive(),false);
 assert.equal(authorizedDeveloperReplay({owner,name:'sample'},owner),false);
 assert.equal(authorizedDeveloperReplay(null,owner),false);
});
test('tutorial card summary uses existing combat ratings, special trait and numerical stats',()=>{
 const card={id:'id',name:'sample',rarity:'N'};
 let observed;
 const scope={mushiverseBattle:{ratings:()=>[3,2,8]},mushiverseSoloStats:c=>(observed=c,{power:130,hp:96,attack:18,defense:14}),
  mushiverseSoloMove:()=>({key:2,name:'必殺技',en:'Move'})};
 assert.deepEqual(tutorialCardInfo(card,'ja',scope),{fighter:{...card,stats:[3,2,8]},hand:'パー',handKey:'paper',power:130,hp:96,attack:18,defense:14,move:'必殺技'});
 assert.deepEqual(observed.stats,[3,2,8]);assert.equal(tutorialCardInfo(card,'en',scope).hand,'Paper');
 assert.equal(tutorialCardInfo(card,'ja',{}),null);
});
