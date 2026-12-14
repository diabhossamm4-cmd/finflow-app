import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMinorUnits,
  formatMinorUnits,
  calculateBasisPointsFee,
  calculateTransferFee,
  addMoney,
  subtractMoney,
  compareMoney
} from '../src/utils/money.js';

test('Transfer review uses the minimum fee and rounds half-up at the boundary', () => {
  assert.equal(calculateTransferFee(1000n), 50n);
  assert.equal(calculateTransferFee(10099n), 50n);
  assert.equal(calculateTransferFee(10100n), 51n);
  assert.equal(calculateTransferFee(15000n), 75n);
});

test('Money Engine: parseMinorUnits parses valid decimal strings into BigInt minor units', () => {
  assert.equal(parseMinorUnits('100.00'), 10000n);
  assert.equal(parseMinorUnits('100.50'), 10050n);
  assert.equal(parseMinorUnits('100.5'), 10050n);
  assert.equal(parseMinorUnits('25'), 2500n);
  assert.equal(parseMinorUnits('0.05'), 5n);
  assert.equal(parseMinorUnits('0.1'), 10n);
  assert.equal(parseMinorUnits('0.00'), 0n);
  assert.equal(parseMinorUnits('0'), 0n);
  assert.equal(parseMinorUnits('1000000.99'), 100000099n);

  // European comma separator support
  assert.equal(parseMinorUnits('100,50'), 10050n);
  assert.equal(parseMinorUnits('0,99'), 99n);

  // Negative amounts
  assert.equal(parseMinorUnits('-50.25'), -5025n);
});

test('Money Engine: parseMinorUnits strictly rejects invalid or non-numeric strings', () => {
  assert.throws(() => parseMinorUnits(''), /INVALID_AMOUNT/);
  assert.throws(() => parseMinorUnits('abc'), /INVALID_AMOUNT/);
  assert.throws(() => parseMinorUnits('100.555'), /INVALID_AMOUNT/); // More than 2 decimals
  assert.throws(() => parseMinorUnits('100.5.5'), /INVALID_AMOUNT/);
  assert.throws(() => parseMinorUnits('100$'), /INVALID_AMOUNT/);
  assert.throws(() => parseMinorUnits('   '), /INVALID_AMOUNT/);
  assert.throws(() => parseMinorUnits(null), /INVALID_AMOUNT/);
  assert.throws(() => parseMinorUnits(undefined), /INVALID_AMOUNT/);
});

test('Money Engine: formatMinorUnits formats BigInt amounts to decimal strings', () => {
  assert.equal(formatMinorUnits(10050n), '100.50');
  assert.equal(formatMinorUnits(5n), '0.05');
  assert.equal(formatMinorUnits(50n), '0.50');
  assert.equal(formatMinorUnits(0n), '0.00');
  assert.equal(formatMinorUnits(123456789n), '1,234,567.89');
  assert.equal(formatMinorUnits(-2500n), '-25.00');

  // With currency code
  assert.equal(formatMinorUnits(10000n, 'USD'), '100.00 USD');
  assert.equal(formatMinorUnits(50000n, 'EUR'), '500.00 EUR');
  assert.equal(formatMinorUnits(2500000n, 'EGP'), '25,000.00 EGP');
});

test('Money Engine: calculateBasisPointsFee applies exact integer fee math without floats', () => {
  // 50 bps = 0.5% (50 / 10,000)
  // On $100.00 (10,000 cents): 10,000 * 50 / 10,000 = 50 cents ($0.50)
  assert.equal(calculateBasisPointsFee(10000n, 50n), 50n);

  // On $1,000.00 (100,000 cents): 100,000 * 50 / 10,000 = 500 cents ($5.00)
  assert.equal(calculateBasisPointsFee(100000n, 50n), 500n);

  // Minimum fee enforcement: $10.00 (1,000 cents) at 0.5% = 5 cents. With min fee = 50 cents:
  assert.equal(calculateBasisPointsFee(1000n, 50n, 50n), 50n);

  // Rejects negative amounts
  assert.throws(() => calculateBasisPointsFee(-100n, 50n), /INVALID_INPUT/);
});

test('Money Engine: Arithmetic utilities preserve strict BigInt integer types', () => {
  const a = 5000n;
  const b = 2500n;

  assert.equal(addMoney(a, b), 7500n);
  assert.equal(subtractMoney(a, b), 2500n);
  assert.equal(compareMoney(a, b), 1);
  assert.equal(compareMoney(b, a), -1);
  assert.equal(compareMoney(a, a), 0);
});
