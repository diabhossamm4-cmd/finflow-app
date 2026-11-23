import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDepositInput } from '../src/utils/validation.js';
import { parseMinorUnits } from '../src/utils/money.js';
import { idempotencyManager } from '../src/utils/idempotency.js';

test('Deposit 11: Valid deposit amounts parse into exact BigInt minor units', () => {
  const v1 = validateDepositInput('100', 'USD');
  assert.equal(v1.valid, true);
  assert.equal(v1.amountCents, 10000n);

  const v2 = validateDepositInput('50.25', 'EUR');
  assert.equal(v2.valid, true);
  assert.equal(v2.amountCents, 5025n);

  const v3 = validateDepositInput('0.05', 'GBP');
  assert.equal(v3.valid, true);
  assert.equal(v3.amountCents, 5n);

  const v4 = validateDepositInput('1000.50', 'EGP');
  assert.equal(v4.valid, true);
  assert.equal(v4.amountCents, 100050n);
});

test('Deposit 12: Zero amount is strictly rejected by client validation', () => {
  const v1 = validateDepositInput('0', 'USD');
  assert.equal(v1.valid, false);
  assert.ok(v1.error?.includes('strictly greater than 0'));

  const v2 = validateDepositInput('0.00', 'EUR');
  assert.equal(v2.valid, false);
  assert.ok(v2.error?.includes('strictly greater than 0'));
});

test('Deposit 13: Negative amounts are strictly rejected by client validation', () => {
  const v1 = validateDepositInput('-50', 'USD');
  assert.equal(v1.valid, false);
  assert.ok(v1.error?.includes('greater than 0') || v1.error?.includes('valid currency amount'));

  const v2 = validateDepositInput('-0.01', 'GBP');
  assert.equal(v2.valid, false);
});

test('Deposit 14: Malformed, empty, and non-numeric inputs are strictly rejected', () => {
  assert.equal(validateDepositInput('', 'USD').valid, false);
  assert.equal(validateDepositInput('   ', 'USD').valid, false);
  assert.equal(validateDepositInput('abc', 'USD').valid, false);
  assert.equal(validateDepositInput('12.345', 'USD').valid, false); // More than 2 decimal places
  assert.equal(validateDepositInput('10,50', 'USD').valid, true); // Comma decimal separator accepted
});

test('Deposit 15: Unsupported currency is strictly rejected', () => {
  const v1 = validateDepositInput('100', 'BTC');
  assert.equal(v1.valid, false);
  assert.ok(v1.error?.includes('Invalid currency'));

  const v2 = validateDepositInput('100', 'JPY');
  assert.equal(v2.valid, false);
});

test('Deposit 16: Idempotency Key generates valid RFC4122 UUID v4', () => {
  idempotencyManager.clearKey('test_deposit');
  const key = idempotencyManager.getOrCreateKey('test_deposit');

  assert.ok(typeof key === 'string');
  assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

  idempotencyManager.clearKey('test_deposit');
});

test('Deposit 17: Critical Financial Invariant - Idempotency Key is PRESERVED across retries', () => {
  idempotencyManager.clearKey('wallet_deposit');

  // 1. Initial attempt gets key
  const firstKey = idempotencyManager.getOrCreateKey('wallet_deposit');

  // 2. Simulated network retry of same operation
  const retryKey = idempotencyManager.getOrCreateKey('wallet_deposit');

  // Must be identically preserved!
  assert.equal(firstKey, retryKey);
  assert.equal(idempotencyManager.hasActiveKey('wallet_deposit'), true);

  // 3. Only after definitive completion is key retired
  idempotencyManager.clearKey('wallet_deposit');
  assert.equal(idempotencyManager.hasActiveKey('wallet_deposit'), false);

  // 4. Subsequent new operation gets fresh key
  const subsequentKey = idempotencyManager.getOrCreateKey('wallet_deposit');
  assert.notEqual(firstKey, subsequentKey);

  idempotencyManager.clearKey('wallet_deposit');
});
