import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const workflow=readFileSync(new URL('../.github/workflows/ios-signed-archive.yml',import.meta.url),'utf8');
test('3D branch may sign only by explicit manual owner-only internal mode',()=>{
 assert.match(workflow,/github\.ref == 'refs\/heads\/dev\/rikuto2-solo-3d-foundation-20261224' && github\.event_name == 'workflow_dispatch'/);
 assert.match(workflow,/inputs\.battle_internal == true && inputs\.review_candidate_upload != true && inputs\.net_receipt_internal != true && inputs\.sandbox_refund_internal != true/);
 assert.match(workflow,/context\.ref === 'refs\/heads\/dev\/rikuto2-solo-3d-foundation-20261224' && context\.eventName === 'workflow_dispatch'/);
 assert.match(workflow,/head_sha:context\.sha,event:'push'/);
 assert.match(workflow,/r\.head_sha === context\.sha && r\.head_branch === 'dev\/rikuto2-solo-3d-foundation-20261224' && r\.conclusion === 'success'/);
 assert.match(workflow,/Verify the owner-only internal audience before signing[\s\S]*?check-owner-testflight\.mjs/);
 assert.match(workflow,/testFlightInternalTestingOnly bool true/);
 assert.match(workflow,/Confirm the processed build is assigned only to the owner[\s\S]*?check-owner-testflight\.mjs --assign/);
 assert.match(workflow,/push:\s*branches: \[main\]/);
});
