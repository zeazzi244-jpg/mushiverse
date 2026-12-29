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
  assert.equal(jobGuard, "github.ref == 'refs/heads/main' || ((github.ref == 'refs/heads/dev/battle-first-navigation' || github.ref == 'refs/heads/dev/battle-rebuild-v2-20261222' || ((github.ref == 'refs/heads/dev/rikuto2-wallet-emergency-internal-20261225' || github.ref == 'refs/heads/dev/rikuto2-card-rarity-internal-20261226') && github.event_name == 'workflow_dispatch')) && inputs.battle_internal == true && inputs.review_candidate_upload != true && inputs.net_receipt_internal != true && inputs.sandbox_refund_internal != true) || (github.ref == 'refs/heads/dev/rikuto2-alba-owner-testflight-20261229' && github.event_name == 'workflow_dispatch' && inputs.battle_internal == true && inputs.general_candidate_upload != true && inputs.review_candidate_upload != true && inputs.net_receipt_internal != true && inputs.sandbox_refund_internal != true && inputs.review_candidate_version == '')");
  assert.ok(workflow.includes("if (context.ref !== 'refs/heads/main' && !((context.ref === 'refs/heads/dev/battle-first-navigation' || context.ref === 'refs/heads/dev/battle-rebuild-v2-20261222' || (context.ref === 'refs/heads/dev/rikuto2-wallet-emergency-internal-20261225' && context.eventName === 'workflow_dispatch') || (context.ref==='refs/heads/dev/rikuto2-alba-owner-testflight-20261229' && context.eventName==='workflow_dispatch' && process.env.GITHUB_RUN_ATTEMPT==='1' && process.env.ALBA_OWNER_GUARD_SHA===context.sha && process.env.REVIEW_CANDIDATE==='false' && process.env.NET_RECEIPT_INTERNAL==='false' && process.env.SANDBOX_REFUND_INTERNAL==='false' && process.env.REQUESTED_CANDIDATE_VERSION==='') || (context.ref === 'refs/heads/dev/rikuto2-card-rarity-internal-20261226' && context.eventName === 'workflow_dispatch' && process.env.REVIEW_CANDIDATE === 'false' && process.env.NET_RECEIPT_INTERNAL === 'false' && process.env.SANDBOX_REFUND_INTERNAL === 'false' && process.env.REQUESTED_CANDIDATE_VERSION === '')) && process.env.TESTFLIGHT_INTERNAL === 'true')) throw new Error('Unexpected signing ref');"));
  assert.match(workflow, /Verify the owner-only internal audience before signing\s+if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs/);
  assert.match(workflow, /Recheck internal distribution immediately before upload\s+if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs/);
  assert.match(workflow, /Confirm the processed build is assigned only to the owner\s+if: inputs\.battle_internal\s+run: node scripts\/check-owner-testflight\.mjs --assign/);
});

test('emergency signing gate rejects anything but latest successful exact-SHA validation', async () => {
  const workflow = read('../.github/workflows/ios-signed-archive.yml');
  const start = workflow.indexOf('      - name: Require exact emergency wallet and battle validation before signing');
  const end = workflow.indexOf('      - name: Require exact card rarity release and browser validation before signing', start);
  const ownerPreflight = workflow.indexOf('      - name: Verify the owner-only internal audience before signing', end);
  assert.ok(start >= 0 && end > start && ownerPreflight > end, 'the validation gate must precede owner preflight and signing');
  const step = workflow.slice(start, end);
  assert.match(step, /if: github\.ref == 'refs\/heads\/dev\/rikuto2-wallet-emergency-internal-20261225'/);
  assert.match(step, /github-token: \$\{\{ github\.token \}\}/);
  assert.match(workflow, /permissions:\s+contents: read\s+actions: read/);
  const lines = step.split('\n');
  const body = lines.slice(lines.findIndex(line => line.trim() === 'script: |') + 1).map(line => line.trimStart()).join('\n');
  const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
  const check = new AsyncFunction('github', 'context', 'core', body);
  const branch = 'dev/rikuto2-wallet-emergency-internal-20261225';
  const sha = 'a'.repeat(40);
  const context = {ref: 'refs/heads/' + branch, sha, eventName: 'workflow_dispatch', repo: {owner: 'zeazzi244-jpg', repo: 'mushiverse'}};
  const candidate = {id: 100, created_at: '2026-12-25T01:00:00Z', head_sha: sha, head_branch: branch,
    name: 'Emergency wallet and battle validation', path: '.github/workflows/wallet-emergency-validation.yml',
    event: 'push', status: 'completed', conclusion: 'success'};
  const execute = (runs, total_count = runs.length, ctx = context) => check({rest: {actions: {
    async listWorkflowRuns(args) {
      assert.deepEqual(args, {...context.repo, workflow_id: 'wallet-emergency-validation.yml', branch, head_sha: sha, per_page: 100});
      return {data: {total_count, workflow_runs: runs}};
    }
  }}}, ctx, {info(){}});
  await execute([candidate]);
  await execute([{...candidate, event: 'workflow_dispatch'}]);
  await assert.rejects(execute([]), /validation history/);
  await assert.rejects(execute([candidate], 2), /validation history/);
  for (const patch of [{head_sha: 'b'.repeat(40)}, {head_branch: 'main'}, {name: 'Other validation'},
    {path: '.github/workflows/other.yml'}, {event: 'pull_request'}]) {
    await assert.rejects(execute([{...candidate, ...patch}]), /run identity/);
  }
  await assert.rejects(execute([{...candidate, status: 'in_progress', conclusion: null}]), /successfully/);
  await assert.rejects(execute([{...candidate, conclusion: 'failure'}]), /successfully/);
  await assert.rejects(execute([candidate, {...candidate, id: 101, created_at: '2026-12-25T01:01:00Z', conclusion: 'failure'}]), /successfully/);
  await execute([{...candidate, conclusion: 'failure'}, {...candidate, id: 101, created_at: '2026-12-25T01:01:00Z'}]);
  await assert.rejects(execute([candidate], 1, {...context, eventName: 'push'}), /identity not verified/);
  await assert.rejects(check({rest: {actions: {async listWorkflowRuns(){throw Error('GitHub API unavailable');}}}}, context, {info(){}}), /GitHub API unavailable/);
});

test('local signing restore independently allows only the manual emergency internal lane', async () => {
  const {signingRefAllowed} = await import('../scripts/restore-ios-signing.mjs');
  const branch = 'refs/heads/dev/rikuto2-wallet-emergency-internal-20261225';
  const mode = {GITHUB_REF: branch, GITHUB_EVENT_NAME: 'workflow_dispatch', TESTFLIGHT_INTERNAL: 'true',
    REVIEW_CANDIDATE: 'false', NET_RECEIPT_INTERNAL: 'false', SANDBOX_REFUND_INTERNAL: 'false'};
  assert.equal(signingRefAllowed(mode), true);
  for (const ref of ['refs/heads/dev/rikuto2-solo-3d-foundation-20261224', 'refs/heads/unknown',
    'refs/tags/dev/rikuto2-wallet-emergency-internal-20261225', undefined]) {
    assert.equal(signingRefAllowed({...mode, GITHUB_REF: ref}), false);
  }
  for (const event of ['push', 'pull_request', '', undefined]) {
    assert.equal(signingRefAllowed({...mode, GITHUB_EVENT_NAME: event}), false);
  }
  for (const value of ['false', 'TRUE', '', undefined]) {
    assert.equal(signingRefAllowed({...mode, TESTFLIGHT_INTERNAL: value}), false);
  }
  for (const flag of ['REVIEW_CANDIDATE', 'NET_RECEIPT_INTERNAL', 'SANDBOX_REFUND_INTERNAL']) {
    for (const value of ['true', 'FALSE', '', undefined]) {
      assert.equal(signingRefAllowed({...mode, [flag]: value}), false);
    }
  }
  // Preserve the pre-existing main and two legacy internal lanes.
  assert.equal(signingRefAllowed({GITHUB_REF: 'refs/heads/main'}), true);
  for (const ref of ['refs/heads/dev/battle-first-navigation', 'refs/heads/dev/battle-rebuild-v2-20261222']) {
    assert.equal(signingRefAllowed({GITHUB_REF: ref, TESTFLIGHT_INTERNAL: 'true'}), true);
    assert.equal(signingRefAllowed({GITHUB_REF: ref, TESTFLIGHT_INTERNAL: 'true', REVIEW_CANDIDATE: 'true'}), false);
    assert.equal(signingRefAllowed({GITHUB_REF: ref, TESTFLIGHT_INTERNAL: 'false'}), false);
  }
  const script = read('../scripts/restore-ios-signing.mjs');
  assert.match(script, /async function prepare\(\)\{\s+if\(!signingRefAllowed\(\)\) throw Error\('Unexpected signing branch or mode'\);\s+const dir/);
  const workflow = read('../.github/workflows/ios-signed-archive.yml');
  const gate = workflow.indexOf('Require exact emergency wallet and battle validation before signing');
  const owner = workflow.indexOf('Verify the owner-only internal audience before signing');
  const restore = workflow.indexOf('Import identity into temporary keychain');
  assert.ok(gate >= 0 && gate < owner && owner < restore, 'exact validation and owner-only audience must precede keychain access');
  assert.match(workflow, /run: \|[\s\S]*?node scripts\/restore-ios-signing\.mjs/);
});
