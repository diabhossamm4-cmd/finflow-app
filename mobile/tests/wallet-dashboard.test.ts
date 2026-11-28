import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMinorUnits } from '../src/utils/money.js';
import { QUERY_KEYS, queryInvalidators, queryClient } from '../src/config/query-client.js';

test('Dashboard 5: Formats zero balances safely for all 4 currencies', () => {
  const zeroUsd = formatMinorUnits(0n, 'USD');
  const zeroEur = formatMinorUnits('0', 'EUR');
  const zeroGbp = formatMinorUnits(0, 'GBP');
  const zeroEgp = formatMinorUnits('0', 'EGP');

  assert.equal(zeroUsd, '0.00 USD');
  assert.equal(zeroEur, '0.00 EUR');
  assert.equal(zeroGbp, '0.00 GBP');
  assert.equal(zeroEgp, '0.00 EGP');
});

test('Dashboard 6: Multi-currency rendering formats minor units deterministically without floats', () => {
  // USD 100.50
  assert.equal(formatMinorUnits('10050', 'USD'), '100.50 USD');
  // EUR 5,432.10
  assert.equal(formatMinorUnits('543210', 'EUR'), '5,432.10 EUR');
  // GBP 99.99
  assert.equal(formatMinorUnits('9999', 'GBP'), '99.99 GBP');
  // EGP 1,250,000.00 (large Egyptian pound balance)
  assert.equal(formatMinorUnits('125000000', 'EGP'), '1,250,000.00 EGP');
});

test('Dashboard 7: Extremely large balance handles arbitrary integer precision safely', () => {
  // 1 billion dollars in cents = 100,000,000,000 cents (overflows standard 32-bit integer)
  const hugeCents = 100000000000n;
  const formatted = formatMinorUnits(hugeCents, 'USD');
  assert.equal(formatted, '1,000,000,000.00 USD');
});

test('Dashboard 8: Negative balance formatting displays safely without corruption', () => {
  // Financial invariant test: If backend ever presents negative amount, format safely
  const negCents = -5025n;
  const formatted = formatMinorUnits(negCents, 'USD');
  assert.equal(formatted, '-50.25 USD');
});

test('Dashboard 9: TanStack Query key and invalidators maintain single source of truth', () => {
  assert.deepEqual(QUERY_KEYS.wallet, ['wallet']);

  // Check invalidator helper exists and is executable
  assert.equal(typeof queryInvalidators.invalidateWallet, 'function');
  assert.equal(typeof queryInvalidators.invalidateAllFinancials, 'function');
});

test('Dashboard 10: Invalidation triggers query refetch on QueryClient', async () => {
  let invalidatedKey = null;
  const originalInvalidate = queryClient.invalidateQueries;

  queryClient.invalidateQueries = async (options) => {
    invalidatedKey = options?.queryKey;
    return;
  };

  try {
    await queryInvalidators.invalidateWallet();
    assert.deepEqual(invalidatedKey, ['wallet']);
  } finally {
    queryClient.invalidateQueries = originalInvalidate;
  }
});
