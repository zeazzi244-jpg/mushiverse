import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the refund harness can only use a server-acknowledged, account-matched Sandbox purchase', () => {
  const store = read('../ios/App/App/MushiverseCoinStore.swift');
  const shop = read('../ios/App/App/MushiverseCoinShopView.swift');
  assert.match(store, /#if MUSHIVERSE_SANDBOX_REFUND_TEST\s+@Published private\(set\) var canRequestSandboxRefund/);
  assert.match(store, /transaction.environment == .sandbox, transaction.productID == Self.sandboxProductID/);
  assert.match(store, /transaction.appAccountToken == account/);
  assert.match(store, /#if MUSHIVERSE_SANDBOX_REFUND_TEST\s+return sandboxPurchasesEnabled && AppStore.canMakePayments/);
  assert.match(store, /proof.fulfillment == "sandbox_test_wallet"[\s\S]+?#if MUSHIVERSE_SANDBOX_REFUND_TEST[\s\S]+?sandboxRefundTransaction = transaction/);
  assert.match(shop, /#if MUSHIVERSE_SANDBOX_REFUND_TEST[\s\S]+?if store.sandboxPurchasesEnabled && store.canRequestSandboxRefund/);
});

test('the main-only signing workflow uploads the harness as TestFlight Internal Only', () => {
  const workflow = read('../.github/workflows/ios-signed-archive.yml');
  assert.match(workflow, /sandbox_refund_internal:[\s\S]+?default: false/);
  assert.match(workflow, /context.ref !== 'refs\/heads\/main'/);
  assert.match(workflow, /distribution_destination=upload/);
  assert.match(workflow, /Add :testFlightInternalTestingOnly bool true/);
  assert.match(workflow, /Upload IPA to App Store Connect for TestFlight\s+if: env.TESTFLIGHT_INTERNAL != 'true' && env.REVIEW_CANDIDATE != 'true'\r?\n/);
});

test('net receipt build uses the internal destination without adding the refund harness', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ios-signed-archive.yml', import.meta.url), 'utf8');
  assert.match(workflow, /net_receipt_internal:/);
  assert.match(workflow, /TESTFLIGHT_INTERNAL: .*inputs\.net_receipt_internal \|\| inputs\.sandbox_refund_internal/);
  assert.match(workflow, /if \[\[ "\$TESTFLIGHT_INTERNAL" == true \]\]; then\s+\/usr\/libexec\/PlistBuddy[^\n]+testFlightInternalTestingOnly/);
  assert.match(workflow, /if \[\[ "\$SANDBOX_REFUND_INTERNAL" == true \]\]; then\s+build_flags\+=\([^\n]+MUSHIVERSE_SANDBOX_REFUND_TEST/);
});

test('review candidate has an explicit upload-only lane and stays out of internal distribution settings', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ios-signed-archive.yml', import.meta.url), 'utf8');
  const verification = readFileSync(new URL('../scripts/check-testflight-processing.mjs', import.meta.url), 'utf8');
  assert.match(workflow, /review_candidate_upload:/);
  assert.match(workflow, /REVIEW_CANDIDATE: .*inputs\.review_candidate_upload/);
  assert.match(workflow, /\|\| "\$REVIEW_CANDIDATE" == true \]\]; then\s+distribution_destination=upload/);
  assert.match(workflow, /without a review submission/);
  assert.match(verification, /REVIEW_CANDIDATE==='true' && audience!=='APP_STORE_ELIGIBLE'/);
});

test('App Store candidates must explicitly match a consistent checked-in marketing version', async () => {
  const {validateMarketingVersion} = await import('../scripts/set-signed-build-number.mjs');
  const project = read('../ios/App/App.xcodeproj/project.pbxproj');
  const workflow = read('../.github/workflows/ios-signed-archive.yml');
  const version = validateMarketingVersion(project, undefined, false);
  assert.equal(validateMarketingVersion(project, version, true), version);
  assert.throws(() => validateMarketingVersion(project, '', true), /candidate_marketing_version_mismatch/);
  assert.throws(() => validateMarketingVersion(project, '1.0.0', true), /candidate_marketing_version_mismatch/);
  assert.throws(() => validateMarketingVersion(project.replace('MARKETING_VERSION = '+version, 'MARKETING_VERSION = 2.1.0'), version, true), /invalid_project_marketing_version/);
  assert.throws(() => validateMarketingVersion(project, version, false), /candidate_version_without_candidate_mode/);
  assert.match(workflow, /if: github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /Print :CFBundleShortVersionString.*SIGNED_MARKETING_VERSION/);
  assert.doesNotMatch(workflow, /MARKETING_VERSION=[0-9]/);
});

test('wallet emergency branch may sign only from manual owner-only battle TestFlight mode', () => {
  const workflow = read('../.github/workflows/ios-signed-archive.yml');
  const jobGuard = workflow.match(/^    if: (.+)\r?$/m)?.[1];
  assert.equal(jobGuard, "github.ref == 'refs/heads/main' || ((github.ref == 'refs/heads/dev/battle-first-navigation' || github.ref == 'refs/heads/dev/battle-rebuild-v2-20261222' || (github.ref == 'refs/heads/dev/rikuto2-wallet-emergency-internal-20261225' && github.event_name == 'workflow_dispatch')) && inputs.battle_internal == true && inputs.review_candidate_upload != true && inputs.net_receipt_internal != true && inputs.sandbox_refund_internal != true)");
  assert.ok(workflow.includes("if (context.ref !== 'refs/heads/main' && !((context.ref === 'refs/heads/dev/battle-first-navigation' || context.ref === 'refs/heads/dev/battle-rebuild-v2-20261222' || (context.ref === 'refs/heads/dev/rikuto2-wallet-emergency-internal-20261225' && context.eventName === 'workflow_dispatch')) && process.env.TESTFLIGHT_INTERNAL === 'true')) throw new Error('Unexpected signing ref');"));
  assert.match(workflow, /Verify the owner-only internal audience before signing\s+if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs/);
  assert.match(workflow, /Recheck internal distribution immediately before upload\s+if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs/);
  assert.match(workflow, /Confirm the processed build is assigned only to the owner\s+if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs --assign/);
});
