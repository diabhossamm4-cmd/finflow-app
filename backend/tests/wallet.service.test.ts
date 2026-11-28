import test from 'node:test';
import assert from 'node:assert/strict';
import { DepositDto } from '../src/wallet/dto/deposit.dto.js';
import { formatMinorUnits } from '../src/wallet/dto/wallet-response.dto.js';

test('DepositDto: Valid inputs pass validation', () => {
  const validUSD = DepositDto.validate({ currency: 'USD', amountCents: 10000 });
  assert.equal(validUSD.valid, true);

  const validEURString = DepositDto.validate({ currency: 'eur', amountCents: '5000' });
  assert.equal(validEURString.valid, true);

  const validBigInt = DepositDto.validate({ currency: 'EGP', amountCents: 25000n });
  assert.equal(validBigInt.valid, true);
});

test('DepositDto: Invalid currency is strictly rejected', () => {
  const invalidCurr = DepositDto.validate({ currency: 'XYZ', amountCents: 10000 });
  assert.equal(invalidCurr.valid, false);
  assert.ok(invalidCurr.errors.some(e => e.includes('Invalid currency')));
});

test('DepositDto: Float and non-integer amounts are strictly rejected', () => {
  // Float number
  const floatNum = DepositDto.validate({ currency: 'USD', amountCents: 10.5 });
  assert.equal(floatNum.valid, false);

  // Float string
  const floatStr = DepositDto.validate({ currency: 'USD', amountCents: '100.25' });
  assert.equal(floatStr.valid, false);

  // Negative amount
  const negNum = DepositDto.validate({ currency: 'USD', amountCents: -500 });
  assert.equal(negNum.valid, false);

  // Zero amount
  const zeroNum = DepositDto.validate({ currency: 'USD', amountCents: 0 });
  assert.equal(zeroNum.valid, false);

  // Non-numeric string
  const strNum = DepositDto.validate({ currency: 'USD', amountCents: 'one_hundred' });
  assert.equal(strNum.valid, false);
});

test('formatMinorUnits: Formats minor units to decimal strings safely without floating point loss', () => {
  assert.equal(formatMinorUnits(10000n, 'USD'), '100.00');
  assert.equal(formatMinorUnits(10000n, 'USD', true), '100.00 USD');
  assert.equal(formatMinorUnits(505n, 'EUR'), '5.05');
  assert.equal(formatMinorUnits(99n, 'GBP'), '0.99');
  assert.equal(formatMinorUnits(0n, 'EGP'), '0.00');
});
