import test from 'node:test';
import assert from 'node:assert/strict';
import { idempotencyManager } from '../src/utils/idempotency.js';

test('IdempotencyManager: Generates valid RFC4122 UUID v4 key', () => {
  const key = idempotencyManager.getOrCreateKey('test_op_1');
  assert.equal(typeof key, 'string');
  assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  idempotencyManager.clearKey('test_op_1');
});

test('IdempotencyManager: Reuses identical key during in-flight retries of same operation', () => {
  const opNamespace = 'transfer_outbound_123';
  const key1 = idempotencyManager.getOrCreateKey(opNamespace);
  const key2 = idempotencyManager.getOrCreateKey(opNamespace);
  const key3 = idempotencyManager.getKey(opNamespace);

  // Critical Invariant: Key MUST NOT change during retries!
  assert.equal(key1, key2);
  assert.equal(key2, key3);
  assert.equal(idempotencyManager.hasActiveKey(opNamespace), true);

  idempotencyManager.clearKey(opNamespace);
});

test('IdempotencyManager: Distinct namespaces receive isolated independent keys', () => {
  const keyA = idempotencyManager.getOrCreateKey('deposit_456');
  const keyB = idempotencyManager.getOrCreateKey('exchange_789');

  assert.notEqual(keyA, keyB);

  idempotencyManager.clearKey('deposit_456');
  idempotencyManager.clearKey('exchange_789');
});

test('IdempotencyManager: clearKey properly retires key and allows fresh key on subsequent operation', () => {
  const opNamespace = 'transfer_lifecycle';
  const key1 = idempotencyManager.getOrCreateKey(opNamespace);

  assert.equal(idempotencyManager.hasActiveKey(opNamespace), true);
  idempotencyManager.clearKey(opNamespace);
  assert.equal(idempotencyManager.hasActiveKey(opNamespace), false);
  assert.equal(idempotencyManager.getKey(opNamespace), null);

  // Subsequent operation generates a NEW key
  const key2 = idempotencyManager.getOrCreateKey(opNamespace);
  assert.notEqual(key1, key2);
  idempotencyManager.clearKey(opNamespace);
});
