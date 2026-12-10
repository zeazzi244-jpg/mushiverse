import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProductionAppleCoinTransaction } from '../supabase/functions/_shared/apple-coin-transaction-policy.mjs';

const packs = [100, 300, 500, 1200, 2500, 5500, 12000];
const catalogs = [
  ['JPN', 'JPY', [160000, 320000, 480000, 980000, 1800000, 3600000, 7800000]],
  ['USA', 'USD', [990, 1990, 2990, 5990, 10990, 21990, 46990]],
  ['GBR', 'GBP', [990, 1990, 2990, 5990, 10990, 21990, 46990]],
];

for (const [storefront, currency, prices] of catalogs) {
  for (const [index, coins] of packs.entries()) {
    test(`${storefront}: ${coins}-coin pack keeps its credit and rejects mismatched, revoked, or non-production evidence`, () => {
      // Synthetic claims only: these prices are not an App Store price table,
      // and this validator runs after—not instead of—Apple signature verification.
      const transactionId = String(10000 + index);
      const expected = {
        environment: 'Production', productId: `mushiverse.coins.${coins}`,
        transactionId, originalTransactionId: transactionId,
        appAccountToken: '123e4567-e89b-42d3-a456-426614174000',
      };
      const transaction = {
        ...expected, bundleId: 'com.rikuto.mushiverse', type: 'Consumable',
        quantity: 1, inAppOwnershipType: 'PURCHASED',
        purchaseDate: 1730000000000, signedDate: 1730000001000,
        storefront, currency, price: prices[index],
      };
      assert.equal(validateProductionAppleCoinTransaction(transaction, expected).coins, coins);
      assert.throws(() => validateProductionAppleCoinTransaction({ ...transaction, environment: 'Sandbox' }, expected), /environment_mismatch/);
      assert.throws(() => validateProductionAppleCoinTransaction({ ...transaction, productId: `mushiverse.coins.${packs[(index + 1) % packs.length]}` }, expected), /product_mismatch/);
      assert.throws(() => validateProductionAppleCoinTransaction({ ...transaction, revocationDate: transaction.signedDate }, expected), /revoked/);
    });
  }
}
