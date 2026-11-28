import test from 'node:test';
import assert from 'node:assert/strict';
import { validateExchangeInput } from '../src/utils/validation.js';

test('Exchange Validation 9: Valid inputs parse to exact BigInt minor units', () => {
  const v1 = validateExchangeInput('100', 'USD', 'EUR');
  assert.equal(v1.valid, true);
  assert.equal(v1.amountCents, 10000n);

  const v2 = validateExchangeInput('50.25', 'EUR', 'USD');
  assert.equal(v2.valid, true);
  assert.equal(v2.amountCents, 5025n);

  const v3 = validateExchangeInput('0.05', 'GBP', 'EGP');
  assert.equal(v3.valid, true);
  assert.equal(v3.amountCents, 5n);

  const v4 = validateExchangeInput('1500,50', 'EGP', 'USD'); // Comma decimal separator accepted
  assert.equal(v4.valid, true);
  assert.equal(v4.amountCents, 150050n);
});

test('Exchange Validation 10: Zero amount is strictly rejected', () => {
  const v1 = validateExchangeInput('0', 'USD', 'EUR');
  assert.equal(v1.valid, false);
  assert.ok(v1.error.includes('strictly greater than 0'));

  const v2 = validateExchangeInput('0.00', 'EUR', 'GBP');
  assert.equal(v2.valid, false);
  assert.ok(v2.error.includes('strictly greater than 0'));
});

test('Exchange Validation 11: Negative amount is strictly rejected', () => {
  const v1 = validateExchangeInput('-100', 'USD', 'EUR');
  assert.equal(v1.valid, false);
  assert.ok(v1.error.includes('greater than 0') || v1.error.includes('valid currency amount'));

  const v2 = validateExchangeInput('-0.01', 'GBP', 'USD');
  assert.equal(v2.valid, false);
});

test('Exchange Validation 12: Identical source and target currencies are strictly rejected', () => {
  const v1 = validateExchangeInput('100', 'USD', 'USD');
  assert.equal(v1.valid, false);
  assert.equal(v1.error, 'Source and destination currencies must differ');

  const v2 = validateExchangeInput('50', 'EUR', 'EUR');
  assert.equal(v2.valid, false);
  assert.equal(v2.error, 'Source and destination currencies must differ');
});

test('Exchange Validation 13: Unsupported source or target currencies are strictly rejected', () => {
  const v1 = validateExchangeInput('100', 'BTC', 'USD');
  assert.equal(v1.valid, false);
  assert.ok(v1.error.includes('Invalid source currency'));

  const v2 = validateExchangeInput('100', 'USD', 'JPY');
  assert.equal(v2.valid, false);
  assert.ok(v2.error.includes('Invalid destination currency'));
});

test('Exchange Validation 14: Malformed, empty, and non-numeric inputs are strictly rejected', () => {
  assert.equal(validateExchangeInput('', 'USD', 'EUR').valid, false);
  assert.equal(validateExchangeInput('   ', 'USD', 'EUR').valid, false);
  assert.equal(validateExchangeInput('abc', 'USD', 'EUR').valid, false);
  assert.equal(validateExchangeInput('10.555', 'USD', 'EUR').valid, false); // >2 decimal places
});

test('Exchange Validation 15: Extremely large amount parses safely without integer overflow', () => {
  // 50 million dollars
  const v = validateExchangeInput('50000000', 'USD', 'EUR');
  assert.equal(v.valid, true);
  assert.equal(v.amountCents, 5000000000n);
});
