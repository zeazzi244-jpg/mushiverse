import assert from 'node:assert/strict';
import test from 'node:test';
import {verifyUploadVersion} from '../scripts/check-ios-upload-version.mjs';

const page=(versionString,appStoreState,next=null)=>({data:[{attributes:{versionString,appStoreState}}],links:{next}});
test('1.0.10 can follow 1.0.9, and an unapproved draft can receive a build',async()=>{
  for(const row of [page('1.0.9','READY_FOR_SALE'),page('1.0.10','PREPARE_FOR_SUBMISSION')]){
    await verifyUploadVersion('1.0.10',async()=>row);
  }
});
test('equal or older trains, paging errors and unknown Apple states stop signing',async()=>{
  for(const row of [page('1.0.10','PENDING_DEVELOPER_RELEASE'),page('1.1','READY_FOR_DISTRIBUTION'),page('1.0.9','UNKNOWN'),{data:[]},page('1','READY_FOR_SALE','https://example.com/x')]){
    await assert.rejects(verifyUploadVersion('1.0.10',async()=>row));
  }
  let calls=0;
  await assert.rejects(verifyUploadVersion('1.0.10',async()=>++calls===1
    ?page('1.0.9','READY_FOR_SALE','https://api.appstoreconnect.apple.com/v1/apps/6826061606/appStoreVersions?cursor=2')
    :page('1.0.10','READY_FOR_SALE')),/exceed/);
  assert.equal(calls,2);
});
