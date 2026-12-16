import {pathToFileURL} from 'node:url';
import {apple} from './restore-ios-signing.mjs';

const approved = new Set(['ACCEPTED','READY_FOR_SALE','READY_FOR_DISTRIBUTION','PENDING_APPLE_RELEASE','PENDING_DEVELOPER_RELEASE','PROCESSING_FOR_APP_STORE','DEVELOPER_REMOVED_FROM_SALE','REMOVED_FROM_SALE','REPLACED_WITH_NEW_VERSION','PREORDER_READY_FOR_SALE']);
const draft = new Set(['PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW','WAITING_FOR_REVIEW','IN_REVIEW','REJECTED','METADATA_REJECTED','DEVELOPER_REJECTED','INVALID_BINARY','WAITING_FOR_EXPORT_COMPLIANCE']);
function parts(value) {
  if(typeof value!=='string'||!/^\d+(\.\d+){0,2}$/.test(value))throw Error('Invalid Apple version');
  return value.split('.').map(Number).concat([0,0]).slice(0,3);
}

export async function verifyUploadVersion(requested, get=apple) {
  const candidate=parts(requested);
  const path='apps/6826061606/appStoreVersions';
  let query=path+'?filter[platform]=IOS&limit=200';
  const visited=new Set();
  while(query){
    if(visited.has(query))throw Error('Repeated Apple version page');
    visited.add(query);
    const result=await get(query);
    if(!Array.isArray(result?.data)||!result.data.length)throw Error('Incomplete Apple version list');
    for(const {attributes} of result.data){
      const state=attributes.appStoreState;
      if(draft.has(state))continue;
      if(!approved.has(state))throw Error('Unrecognized Apple version state');
      const published=parts(attributes.versionString);
      const difference=candidate.map((v,i)=>v-published[i]).find(v=>v!==0)??0;
      if(difference<=0)throw Error('Marketing version must exceed approved version '+attributes.versionString);
    }
    const next=result.links?.next;
    if(!next)break;
    const url=new URL(next);
    if(url.origin!=='https://api.appstoreconnect.apple.com'||url.pathname!=='/v1/'+path)throw Error('Unexpected Apple version page');
    query=path+url.search;
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await verifyUploadVersion(process.env.SIGNED_MARKETING_VERSION);
  console.log('Checked the requested marketing version against Apple before signing.');
}
