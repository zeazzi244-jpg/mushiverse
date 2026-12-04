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
  assert.match(workflow, /Upload IPA to App Store Connect for TestFlight\s+if: env.SANDBOX_REFUND_INTERNAL != 'true'/);
});
