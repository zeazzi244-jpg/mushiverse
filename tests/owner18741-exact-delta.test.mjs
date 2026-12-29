import test from 'node:test';import assert from 'node:assert/strict';
import {compareOwner18641Delta,compareOwner18741Delta,OWNER_18641_ID,OWNER_18741_ID} from '../scripts/audit-beta-partial-18241.mjs';
const group=ids=>[['g','internal',true,false,null,ids,[['tester','hash','INTERNAL']]]];
const versions=[['v','1.0.11','READY_FOR_DISTRIBUTION','MANUAL','old']];
const before=compareOwner18641Delta(group(['old',OWNER_18641_ID]),versions,{approvedUploadVerified:true,ownerOnlyInternal:true});
const opt={approved18641:true,approved18741:true,ownerOnlyInternal:true,expectedIntermediate:before.actualProtectedFingerprint};
test('only exact two approved owner relations are subtracted with intermediate proof',()=>{
 const after=compareOwner18741Delta(group(['old',OWNER_18641_ID,OWNER_18741_ID]),versions,opt);
 assert.equal(after.protectedFingerprint,before.protectedFingerprint);
 assert.equal(after.approvedRelationshipCount,2);assert.equal(after.approvedOwner18741OnlyCandidate,true);
});
test('extra relationship, missing or duplicate exact build cannot reset intermediate baseline',()=>{
 for(const ids of [['old',OWNER_18641_ID,OWNER_18741_ID,'extra'],['old',OWNER_18641_ID],['old',OWNER_18641_ID,OWNER_18741_ID,OWNER_18741_ID]])
 assert.throws(()=>compareOwner18741Delta(group(ids),versions,opt));
});
test('wrong authorization, external membership or app-store attachment fails closed',()=>{
 for(const o of [{approved18741:false},{approved18641:false},{ownerOnlyInternal:false},{externalMemberships18741:1},{externalMemberships18641:1}])
 assert.throws(()=>compareOwner18741Delta(group(['old',OWNER_18641_ID,OWNER_18741_ID]),versions,{...opt,...o}));
 assert.throws(()=>compareOwner18741Delta(group(['old',OWNER_18641_ID,OWNER_18741_ID]),[['v','1.0.12','PREPARE_FOR_SUBMISSION','MANUAL',OWNER_18741_ID]],opt));
});
