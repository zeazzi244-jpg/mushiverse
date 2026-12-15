import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
export const SOURCE='14d7e5804f30990c619d0422165464521ab23859';
export const REF='refs/heads/ci/owner-internal-sessionfix-20261216';
export const MARKER='release-triggers/owner-internal-sessionfix-20261216.txt';
export const ONLY_FILES=Object.freeze([
  '.github/workflows/ios-signed-archive.yml', MARKER,
  'scripts/restore-ios-signing.mjs','scripts/owner-internal-lane.mjs',
  'scripts/check-owner-testflight.mjs','tests/owner-internal-lane.test.mjs'
].sort());
export function validateOwnerLane(env,sourceParent,head,paths,markerValue){
  if(env.GITHUB_REF!==REF||env.GITHUB_EVENT_NAME!=='push'||
     env.GITHUB_RUN_ATTEMPT!=='1'||env.TESTFLIGHT_INTERNAL!=='true'||
     env.REVIEW_CANDIDATE!=='false'||env.SANDBOX_REFUND_INTERNAL!=='false'||
     env.NET_RECEIPT_INTERNAL!=='true'||env.GITHUB_SHA!==head||
     sourceParent!==SOURCE||markerValue.trim()!==SOURCE)
    throw Error('One-time owner-only signing gate rejected this run.');
  if(JSON.stringify([...paths].sort())!==JSON.stringify(ONLY_FILES))
    throw Error('One-time signing tree contains unexpected changes.');
}
export function assertOwnerLane(env=process.env){
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  const parents=git('rev-list','--parents','-n1','HEAD').split(' ');
  if(parents.length!==2)throw Error('Unexpected one-time signing parent.');
  validateOwnerLane(env,parents[1],parents[0],git('diff','--name-only',parents[1],parents[0]).split('\n'),readFileSync(MARKER,'utf8'));
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  assertOwnerLane();
  console.log('Verified one-time, owner-only internal build source and allowed files.');
}

