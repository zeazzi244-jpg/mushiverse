import test from 'node:test';import assert from 'node:assert/strict';
import {compareOwner18641Delta,compareOwner18741Delta,compareOwner18841Delta,compareGeneral19041Delta,compareGeneralReviewDelta,compareOwner19541Delta,OWNER_19541_ID,GENERAL_VERSION_ID,OWNER_18641_ID,OWNER_18741_ID,OWNER_18841_ID,GENERAL_19041_ID} from '../scripts/audit-beta-partial-18241.mjs';
const group=ids=>[['g','internal',true,true,null,ids,[['tester','hash','INTERNAL']]]];
const versions=[['v','1.0.11','READY_FOR_DISTRIBUTION','MANUAL','old']];
const before=compareOwner18641Delta(group(['old',OWNER_18641_ID]),versions,{approvedUploadVerified:true,ownerOnlyInternal:true});
const middle=compareOwner18741Delta(group(['old',OWNER_18641_ID,OWNER_18741_ID]),versions,{approved18641:true,approved18741:true,ownerOnlyInternal:true,expectedIntermediate:before.actualProtectedFingerprint});
const opt={approved18641:true,approved18741:true,approved18841:true,ownerOnlyInternal:true,expectedIntermediate18641:before.actualProtectedFingerprint,expectedIntermediate18741:middle.actualProtectedFingerprint};
const ids=['old',OWNER_18641_ID,OWNER_18741_ID,OWNER_18841_ID];
const prior=compareOwner18841Delta(group(ids),versions,opt);
const latest={...opt,approvedGeneral19041:true,expectedIntermediate:prior.actualProtectedFingerprint};
test('exact authorized eligible 19041 auto owner relationship removed before unchanged three prior proofs',()=>{const out=compareGeneral19041Delta(group([...ids,GENERAL_19041_ID]),versions,latest);assert.equal(out.protectedFingerprint,before.protectedFingerprint);assert.equal(out.approvedRelationshipCount,4);assert.equal(out.approvedGeneral19041OnlyCandidate,true);});
test('general delta rejects unapproved, missing or duplicate relation, other relationships, attachment and public audience',()=>{for(const x of [{approvedGeneral19041:false},{externalMemberships19041:1},{expectedIntermediate:'wrong'}])assert.throws(()=>compareGeneral19041Delta(group([...ids,GENERAL_19041_ID]),versions,{...latest,...x}));for(const x of [ids,[...ids,GENERAL_19041_ID,GENERAL_19041_ID],[...ids,GENERAL_19041_ID,'extra']])assert.throws(()=>compareGeneral19041Delta(group(x),versions,latest));assert.throws(()=>compareGeneral19041Delta(group([...ids,GENERAL_19041_ID]),[['v','1.0.12','PREPARE_FOR_SUBMISSION','MANUAL',GENERAL_19041_ID]],latest));});

const vbase=[...versions,[GENERAL_VERSION_ID,'1.0.12','PREPARE_FOR_SUBMISSION','MANUAL',null]];
const b1=compareOwner18641Delta(group(['old',OWNER_18641_ID]),vbase,{approvedUploadVerified:true,ownerOnlyInternal:true});
const b2=compareOwner18741Delta(group(['old',OWNER_18641_ID,OWNER_18741_ID]),vbase,{approved18641:true,approved18741:true,ownerOnlyInternal:true,expectedIntermediate:b1.actualProtectedFingerprint});
const o3={approved18641:true,approved18741:true,approved18841:true,ownerOnlyInternal:true,expectedIntermediate18641:b1.actualProtectedFingerprint,expectedIntermediate18741:b2.actualProtectedFingerprint};
const b3=compareOwner18841Delta(group(ids),vbase,o3);
const o4={...o3,approvedGeneral19041:true,expectedIntermediate:b3.actualProtectedFingerprint};
const b4=compareGeneral19041Delta(group([...ids,GENERAL_19041_ID]),vbase,o4);
test('authorized general review normalizes only exact manual target attach and recognized review state',()=>{const o={...o4,approvedGeneralReview:true,expectedIntermediateReview:b4.actualProtectedFingerprint};for(const state of ['PREPARE_FOR_SUBMISSION','WAITING_FOR_REVIEW','PENDING_DEVELOPER_RELEASE','REJECTED']){const current=[...versions,[GENERAL_VERSION_ID,'1.0.12',state,'MANUAL',GENERAL_19041_ID]];const result=compareGeneralReviewDelta(group([...ids,GENERAL_19041_ID]),current,o);assert.equal(result.protectedFingerprint,b1.protectedFingerprint);assert.equal(result.approvedGeneralReviewOnly,true);}for(const x of [[GENERAL_VERSION_ID,'1.0.12','READY_FOR_DISTRIBUTION','MANUAL',GENERAL_19041_ID],[GENERAL_VERSION_ID,'1.0.12','WAITING_FOR_REVIEW','AFTER_APPROVAL',GENERAL_19041_ID],[GENERAL_VERSION_ID,'1.0.12','WAITING_FOR_REVIEW','MANUAL','wrong']])assert.throws(()=>compareGeneralReviewDelta(group([...ids,GENERAL_19041_ID]),[...versions,x],o));});

test('19541 exact singleton owner relation and prior verified review state only',()=>{
 const o={...o4,approvedGeneralReview:true,expectedIntermediateReview:b4.actualProtectedFingerprint};
 const vs=[...versions,[GENERAL_VERSION_ID,'1.0.12','WAITING_FOR_REVIEW','MANUAL',GENERAL_19041_ID]];
 const previous=compareGeneralReviewDelta(group([...ids,GENERAL_19041_ID]),vs,o);
 const opts={...o,approvedOwner19541:true,expectedPrior19541:previous.actualProtectedFingerprint};
 const latestIds=[...ids,GENERAL_19041_ID,OWNER_19541_ID];
 const result=compareOwner19541Delta(group(latestIds),vs,opts);
 assert.equal(result.approvedRelationshipCount,5);assert.equal(result.protectedFingerprint,b1.protectedFingerprint);
 assert.equal(result.approvedOwner19541OnlyCandidate,true);
 for(const x of [{approvedOwner19541:false},{externalMemberships19541:1},{expectedPrior19541:'wrong'}])assert.throws(()=>compareOwner19541Delta(group(latestIds),vs,{...opts,...x}));
 for(const x of [latestIds.filter(id=>id!==OWNER_19541_ID),[...latestIds,OWNER_19541_ID],[...latestIds,'extra']])assert.throws(()=>compareOwner19541Delta(group(x),vs,opts));
 assert.throws(()=>compareOwner19541Delta(group(latestIds),[...vs,['v2','1.0.13','PREPARE_FOR_SUBMISSION','MANUAL',OWNER_19541_ID]],opts));
 const newer=vs.map(v=>v[0]===GENERAL_VERSION_ID?[GENERAL_VERSION_ID,'1.0.12','IN_REVIEW','MANUAL',GENERAL_19041_ID]:v);
 assert.equal(compareOwner19541Delta(group(latestIds),newer,opts).protectedFingerprint,b1.protectedFingerprint);
});
