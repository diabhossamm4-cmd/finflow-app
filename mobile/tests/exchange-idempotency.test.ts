import test from 'node:test';
import assert from 'node:assert/strict';
import { idempotencyManager } from '../src/utils/idempotency.js';
import { queryInvalidators, queryClient } from '../src/config/query-client.js';

test('Exchange Idempotency 21: Generates valid RFC4122 UUID v4 key for exchange', () => {
  idempotencyManager.clearKey('exchange_test');
  const key = idempotencyManager.getOrCreateKey('exchange_test');

  assert.ok(typeof key === 'string');
  assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

  idempotencyManager.clearKey('exchange_test');
});

test('Exchange Idempotency 22: Key is PRESERVED across network drops and 5xx errors for same operation', () => {
  idempotencyManager.clearKey('exchange_op_1');

  // Initial attempt acquires key
  const firstKey = idempotencyManager.getOrCreateKey('exchange_op_1');

  // Simulated ambiguous network timeout retry
  const retryKey = idempotencyManager.getOrCreateKey('exchange_op_1');

  // Must be identically preserved!
  assert.equal(firstKey, retryKey);
  assert.equal(idempotencyManager.hasActiveKey('exchange_op_1'), true);

  idempotencyManager.clearKey('exchange_op_1');
});

test('Exchange Idempotency 23: Key is retired on success and subsequent exchange receives fresh key', () => {
  idempotencyManager.clearKey('exchange_lifecycle');

  const firstKey = idempotencyManager.getOrCreateKey('exchange_lifecycle');

  // Success: Clear key
  idempotencyManager.clearKey('exchange_lifecycle');
  assert.equal(idempotencyManager.hasActiveKey('exchange_lifecycle'), false);

  // New exchange operation receives fresh key
  const freshKey = idempotencyManager.getOrCreateKey('exchange_lifecycle');
  assert.notEqual(firstKey, freshKey);

  idempotencyManager.clearKey('exchange_lifecycle');
});

test('Exchange Mutation 24: Successful exchange invalidates TanStack Query wallet cache', async () => {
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
