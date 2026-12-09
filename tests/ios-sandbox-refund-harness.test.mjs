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

test('isolated workflow can only start a manual run on the exact owner QA branch', () => {
  const workflow = read('../.github/workflows/ios-signed-archive.yml');
  const signing = read('../scripts/restore-ios-signing.mjs');
  assert.match(workflow, /sandbox_refund_internal:[\s\S]+?default: false/);
  assert.match(workflow, /github.ref == 'refs\/heads\/qa\/owner-only-overseas-iap'/);
  assert.match(workflow, /github.actor == 'zeazzi244-jpg' && github.triggering_actor == 'zeazzi244-jpg'/);
  assert.match(workflow, /github.event_name == 'workflow_dispatch'/);
  assert.match(workflow, /inputs.sandbox_refund_internal == true/);
  assert.match(workflow, /context.ref !== 'refs\/heads\/qa\/owner-only-overseas-iap'/);
  assert.match(signing, /GITHUB_REF!=='refs\/heads\/qa\/owner-only-overseas-iap'/);
  assert.doesNotMatch(workflow, /\n  (push|pull_request):|github.ref == 'refs\/heads\/main'/);
});

test('the QA archive has no public, external testing or App Store review lane', () => {
  const workflow = read('../.github/workflows/ios-signed-archive.yml');
  const verification = read('../scripts/check-testflight-processing.mjs');
  assert.match(workflow, /TESTFLIGHT_INTERNAL: 'true'/);
  assert.match(workflow, /SANDBOX_REFUND_INTERNAL: 'true'/);
  assert.match(workflow, /SWIFT_ACTIVE_COMPILATION_CONDITIONS[^\n]+MUSHIVERSE_SANDBOX_REFUND_TEST/);
  assert.match(workflow, /<key>destination<\/key><string>upload<\/string>/);
  assert.match(workflow, /<key>testFlightInternalTestingOnly<\/key><true\/>/);
  assert.doesNotMatch(workflow, /altool|upload-artifact|review_candidate|APP_STORE_ELIGIBLE/);
  assert.match(verification, /TESTFLIGHT_INTERNAL==='true' && audience!=='INTERNAL_ONLY'/);
});

test('sandbox-only QA build also refuses reconciliation of older Production transactions', () => {
  const store = read('../ios/App/App/MushiverseCoinStore.swift');
  assert.match(store, /#if !MUSHIVERSE_SANDBOX_REFUND_TEST\s+await reconcileUnlaunchedCheckouts/);
  const beforeRequest = store.split('private func process(')[1].split('let claimEndpoint')[0];
  assert.match(beforeRequest, /#if MUSHIVERSE_SANDBOX_REFUND_TEST\s+guard isSandbox else \{ return \}/);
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
  assert.equal(version, '1.0.9');
  assert.match(workflow, /Print :CFBundleShortVersionString.*SIGNED_MARKETING_VERSION/);
  assert.doesNotMatch(workflow, /MARKETING_VERSION=[0-9]/);
});
