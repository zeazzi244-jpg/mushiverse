import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allowedSigningRef} from '../scripts/restore-ios-signing.mjs';
test('the named solo branch signs only internal owner-test mode, rejecting other refs and candidate modes',()=>{
 const env={GITHUB_REF:'refs/heads/dev/battle-hud-polish-b2888e4',TESTFLIGHT_INTERNAL:'true'};
 assert.equal(allowedSigningRef(env),true);
 assert.equal(allowedSigningRef({...env,TESTFLIGHT_INTERNAL:'false'}),false);
 for(const flag of ['REVIEW_CANDIDATE','NET_RECEIPT_INTERNAL','SANDBOX_REFUND_INTERNAL'])assert.equal(allowedSigningRef({...env,[flag]:'true'}),false);
 assert.equal(allowedSigningRef({...env,GITHUB_REF:'refs/heads/dev/unknown'}),false);
 assert.equal(allowedSigningRef({GITHUB_REF:'refs/heads/main'}),true);
 const ci=readFileSync('.github/workflows/ios-signed-archive.yml','utf8');
 assert.match(ci,/dev\/battle-hud-polish-b2888e4[^\n]+inputs\.battle_internal == true[^\n]+inputs\.review_candidate_upload != true[^\n]+inputs\.net_receipt_internal != true[^\n]+inputs\.sandbox_refund_internal != true/);
 assert.match(ci,/Verify the owner-only internal audience before signing/);
 assert.match(ci,/Recheck internal distribution immediately before upload/);
 assert.match(ci,/testFlightInternalTestingOnly bool true/);
 assert.match(ci,/check-owner-testflight\.mjs --assign/);
});
