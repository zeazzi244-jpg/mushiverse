// Limited, explicitly dispatched metadata-only lane. No signing, no review submission, no tester invite.
import {apple} from './restore-ios-signing.mjs';
import {prepareBetaMetadata,BRANCH} from './pilot-beta-metadata-18241.mjs';
import {fileURLToPath} from 'node:url';
export function validMetadataDispatch(env=process.env){
 return env.GITHUB_REPOSITORY==='zeazzi244-jpg/mushiverse'&&env.GITHUB_REF==='refs/heads/'+BRANCH&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&
 /^[0-9a-f]{40}$/.test(env.GITHUB_SHA??'')&&env.GITHUB_SHA===env.PILOT_METADATA_EXPECTED_SHA&&env.GITHUB_SHA===env.PILOT_METADATA_CI_VERIFIED_SHA&&
 env.PILOT_METADATA_PREPARE==='true'&&env.PILOT_CONTACT_REUSE_VERIFIED==='true'&&env.PILOT_DEDICATED_ACCOUNT_EXISTS_VERIFIED==='true'&&
 env.PILOT_UPLOAD_VERIFIED==='true'&&env.PILOT_APPLE_BASELINE==='da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973';
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  if(!validMetadataDispatch())throw Error('EXACT_DISPATCH_NOT_AUTHORIZED');
  // prepareBetaMetadata starts with live GET proof of baseline and empty prior beta state, and stops on any change.
  const result=await prepareBetaMetadata({approved:true,contactReuseApproved:true,dedicatedAccountExistsVerified:true,uploadVerified:true,baseline:process.env.PILOT_APPLE_BASELINE,request:apple});
  console.log(JSON.stringify(result));
 }catch(e){
  const http=String(e?.message).match(/HTTP (\d{3})$/);
  console.error('Metadata preparation stopped: '+(http?'HTTP '+http[1]:/^[A-Z_]+$/.test(String(e?.message))?e.message:'UNKNOWN_BLOCKER'));
  process.exitCode=1;
 }
}
