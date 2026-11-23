import test from 'node:test';
import assert from 'node:assert/strict';
import { useTransferStore, TRANSFER_IDEMPOTENCY_NAMESPACE } from '../src/stores/transfer-store.js';
import { idempotencyManager } from '../src/utils/idempotency.js';

test('Transfer Idempotency 1: Generates valid RFC4122 UUID v4 key under transfer_wizard namespace', () => {
  useTransferStore.getState().resetTransfer();

  const key = useTransferStore.getState().acquireIdempotencyKey();
  assert.ok(key, 'Key must be defined');
  assert.equal(typeof key, 'string');
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  assert.ok(uuidRegex.test(key), `Key "${key}" must be valid UUID v4`);
});

test('Transfer Idempotency 2: Key is PRESERVED across network drops and retries of same transfer', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setSelectedBeneficiary('ben-test-001', 'USD');
  useTransferStore.getState().setAmount('100.00', 10000n);

  const initialKey = useTransferStore.getState().acquireIdempotencyKey();

  // Simulate network retry: caller acquires key again
  const retryKey = useTransferStore.getState().acquireIdempotencyKey();
  assert.equal(retryKey, initialKey, 'Idempotency key must remain identical across retries');

  // Direct check on idempotencyManager
  const managerKey = idempotencyManager.getKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
  assert.equal(managerKey, initialKey);
});

test('Transfer Idempotency 3: Key is CLEARED when recipient changes to prevent 409 Conflict', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setSelectedBeneficiary('ben-test-001', 'USD');
  const key1 = useTransferStore.getState().acquireIdempotencyKey();

  // Change recipient
  useTransferStore.getState().setSelectedBeneficiary('ben-test-002', 'USD');
  assert.equal(useTransferStore.getState().idempotencyKey, null, 'Active key must be cleared on recipient change');

  // Acquire new key
  const key2 = useTransferStore.getState().acquireIdempotencyKey();
  assert.notEqual(key1, key2, 'New recipient must receive fresh idempotency key');
});

test('Transfer Idempotency 4: Key is CLEARED when amount changes to prevent 409 Conflict', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setAmount('50.00', 5000n);
  const key1 = useTransferStore.getState().acquireIdempotencyKey();

  // Change amount
  useTransferStore.getState().setAmount('75.00', 7500n);
  assert.equal(useTransferStore.getState().idempotencyKey, null, 'Active key must be cleared on amount change');

  // Acquire new key
  const key2 = useTransferStore.getState().acquireIdempotencyKey();
  assert.notEqual(key1, key2, 'Altered amount must receive fresh idempotency key');
});

test('Transfer Idempotency 5: Key is CLEARED on terminal success (resetTransfer)', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setSelectedBeneficiary('ben-001', 'USD');
  useTransferStore.getState().acquireIdempotencyKey();
  assert.ok(useTransferStore.getState().idempotencyKey);

  // Terminal success reset
  useTransferStore.getState().resetTransfer();
  assert.equal(useTransferStore.getState().idempotencyKey, null);
  assert.equal(useTransferStore.getState().selectedBeneficiaryId, null);
  assert.equal(useTransferStore.getState().amountCents, 0n);
  assert.equal(idempotencyManager.getKey(TRANSFER_IDEMPOTENCY_NAMESPACE), null);
});

test('Transfer Idempotency 6: Key is CLEARED when reference changes to prevent 409 Conflict', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setReference('Rent payment');
  const key1 = useTransferStore.getState().acquireIdempotencyKey();
  assert.ok(key1, 'Key must be acquired');

  // Change reference
  useTransferStore.getState().setReference('Dinner bill');
  assert.equal(useTransferStore.getState().idempotencyKey, null, 'Active key must be cleared on reference change');
  assert.equal(idempotencyManager.getKey(TRANSFER_IDEMPOTENCY_NAMESPACE), null, 'Manager key must be cleared on reference change');
});

test('Transfer Idempotency 7: Key is CLEARED when currency changes to prevent 409 Conflict', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setCurrency('USD');
  const key1 = useTransferStore.getState().acquireIdempotencyKey();
  assert.ok(key1, 'Key must be acquired');

  // Change currency
  useTransferStore.getState().setCurrency('EUR');
  assert.equal(useTransferStore.getState().idempotencyKey, null, 'Active key must be cleared on currency change');
  assert.equal(idempotencyManager.getKey(TRANSFER_IDEMPOTENCY_NAMESPACE), null, 'Manager key must be cleared on currency change');
});

test('Transfer Idempotency 8: Changing reference then acquiring a key produces a new UUID', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setReference('Invoice #101');
  const key1 = useTransferStore.getState().acquireIdempotencyKey();

  useTransferStore.getState().setReference('Invoice #102');
  const key2 = useTransferStore.getState().acquireIdempotencyKey();

  assert.ok(key1 && key2);
  assert.notEqual(key1, key2, 'Changing reference must generate a distinct UUID');
});

test('Transfer Idempotency 9: Changing currency then acquiring a key produces a new UUID', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setCurrency('USD');
  const key1 = useTransferStore.getState().acquireIdempotencyKey();

  useTransferStore.getState().setCurrency('GBP');
  const key2 = useTransferStore.getState().acquireIdempotencyKey();

  assert.ok(key1 && key2);
  assert.notEqual(key1, key2, 'Changing currency must generate a distinct UUID');
});

test('Transfer Idempotency 10: Unchanged reference does NOT unnecessarily clear the key', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setReference('Office Supplies');
  const key1 = useTransferStore.getState().acquireIdempotencyKey();

  // Setting the same reference
  useTransferStore.getState().setReference('Office Supplies');
  assert.equal(useTransferStore.getState().idempotencyKey, key1, 'Identical reference must preserve active key');
  assert.equal(idempotencyManager.getKey(TRANSFER_IDEMPOTENCY_NAMESPACE), key1);
});

test('Transfer Idempotency 11: Unchanged currency does NOT unnecessarily clear the key', () => {
  useTransferStore.getState().resetTransfer();
  useTransferStore.getState().setCurrency('EUR');
  const key1 = useTransferStore.getState().acquireIdempotencyKey();

  // Setting the same currency
  useTransferStore.getState().setCurrency('EUR');
  assert.equal(useTransferStore.getState().idempotencyKey, key1, 'Identical currency must preserve active key');
  assert.equal(idempotencyManager.getKey(TRANSFER_IDEMPOTENCY_NAMESPACE), key1);
});
