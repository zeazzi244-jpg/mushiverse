import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validMetadataDispatch} from '../scripts/run-pilot-beta-metadata-18241.mjs';
const sha='a'.repeat(40),env={GITHUB_REPOSITORY:'zeazzi244-jpg/mushiverse',GITHUB_REF:'refs/heads/dev/rikuto2-review-beta-metadata-guard-18241-20261229',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:sha,
 PILOT_METADATA_EXPECTED_SHA:sha,PILOT_METADATA_CI_VERIFIED_SHA:sha,PILOT_METADATA_PREPARE:'true',PILOT_CONTACT_REUSE_VERIFIED:'true',PILOT_DEDICATED_ACCOUNT_EXISTS_VERIFIED:'true',PILOT_UPLOAD_VERIFIED:'true',
 PILOT_APPLE_BASELINE:'da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973'};
test('exact manual candidate + completed CI proof + approved contact and dedicated account existence only',()=>{
 assert.equal(validMetadataDispatch(env),true);
 for(const patch of [{GITHUB_REF:'refs/heads/main'},{GITHUB_EVENT_NAME:'push'},{GITHUB_REPOSITORY:'other/repo'},{PILOT_METADATA_EXPECTED_SHA:'wrong'},{PILOT_METADATA_CI_VERIFIED_SHA:'wrong'},{PILOT_METADATA_PREPARE:'false'},{PILOT_CONTACT_REUSE_VERIFIED:'false'},{PILOT_DEDICATED_ACCOUNT_EXISTS_VERIFIED:'false'},{PILOT_UPLOAD_VERIFIED:'false'},{PILOT_APPLE_BASELINE:'wrong'}])assert.equal(validMetadataDispatch({...env,...patch}),false);
});
test('separate metadata job no signing or review dispatch, default false, exact candidate and branch guard',()=>{
 const y=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 assert.match(y,/pilot_metadata_prepare:[\s\S]+?default: false/);
 const signed=y.match(/^  signed-archive:\n    if: (.+)$/m)?.[1];
 assert.ok(signed&&!signed.includes('review-beta-metadata-guard'));
 const job=y.slice(y.indexOf('  beta-metadata-prepare-only:'));
 assert.match(job,/github.event_name == 'workflow_dispatch'/);
 assert.match(job,/inputs.pilot_metadata_expected_sha == github.sha/);
 assert.match(job,/inputs.review_candidate_upload != true/);assert.match(job,/inputs.online_pilot_external_upload != true/);
 assert.ok(job.indexOf('Verify exact metadata candidate')<job.indexOf('run: node scripts/run-pilot-beta-metadata-18241.mjs'));
 assert.doesNotMatch(job,/xcodebuild|betaAppReviewSubmissions|betaTesters|appStoreVersionReleaseRequests|--assign/);
});
