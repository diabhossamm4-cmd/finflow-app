import test from 'node:test';
import assert from 'node:assert/strict';
import { CreateTransferDto, calculateTransferFee } from '../src/transfer/dto/create-transfer.dto.js';
import { TransferResponseDto } from '../src/transfer/dto/transfer-response.dto.js';
import { VALID_TRANSFER_TRANSITIONS, TransferService } from '../src/transfer/services/transfer.service.js';

test('Transfer Unit: calculateTransferFee applies 0.5% with 50 cents minimum using BigInt integer arithmetic', () => {
  // $10.00 (1,000 cents): 0.5% = 5 cents < 50 cents min -> 50 cents
  assert.equal(calculateTransferFee(1000n), 50n);

  // $50.00 (5,000 cents): 0.5% = 25 cents < 50 cents min -> 50 cents
  assert.equal(calculateTransferFee(5000n), 50n);

  // $100.00 (10,000 cents): 0.5% = 50 cents == 50 cents min -> 50 cents
  assert.equal(calculateTransferFee(10000n), 50n);
  assert.equal(calculateTransferFee(10099n), 50n);
  assert.equal(calculateTransferFee(10100n), 51n);

  // $150.00 (15,000 cents): 0.5% = 75 cents -> 75 cents
  assert.equal(calculateTransferFee(15000n), 75n);

  // $200.00 (20,000 cents): 0.5% = 100 cents -> 100 cents
  assert.equal(calculateTransferFee(20000n), 100n);

  // Zero floating-point arithmetic verified
  assert.equal(typeof calculateTransferFee(10000n), 'bigint');
});

test('Transfer Unit: CreateTransferDto validates valid inputs correctly', () => {
  const result = CreateTransferDto.validate({
    beneficiary_id: 'b819f72a-15a1-4720-8c9c-defb62c80bc3',
    currency: 'USD',
    amount_cents: 10000,
    pin: '1234',
    reference: 'Invoice 104'
  });

  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.parsed.beneficiaryId, 'b819f72a-15a1-4720-8c9c-defb62c80bc3');
  assert.equal(result.parsed.currency, 'USD');
  assert.equal(result.parsed.amountCents, 10000n);
  assert.equal(result.parsed.pin, '1234');
  assert.equal(result.parsed.reference, 'Invoice 104');
});

test('Transfer Unit: CreateTransferDto supports camelCase fields and defaults reference', () => {
  const result = CreateTransferDto.validate({
    beneficiaryId: 'b819f72a-15a1-4720-8c9c-defb62c80bc3',
    currency: 'eur',
    amountCents: '2500',
    pin: '5678'
  });

  assert.equal(result.valid, true);
  assert.equal(result.parsed.currency, 'EUR');
  assert.equal(result.parsed.amountCents, 2500n);
  assert.equal(result.parsed.reference, 'Transfer');
});

test('Transfer Unit: CreateTransferDto strictly rejects zero, negative, and float amounts', () => {
  // Zero amount
  const zero = CreateTransferDto.validate({
    beneficiary_id: 'b1',
    currency: 'USD',
    amount_cents: 0,
    pin: '1234'
  });
  assert.equal(zero.valid, false);
  assert.ok(zero.errors.some(e => e.includes('strictly greater than 0')));

  // Negative amount
  const negative = CreateTransferDto.validate({
    beneficiary_id: 'b1',
    currency: 'USD',
    amount_cents: -500,
    pin: '1234'
  });
  assert.equal(negative.valid, false);

  // Floating point amount
  const floatVal = CreateTransferDto.validate({
    beneficiary_id: 'b1',
    currency: 'USD',
    amount_cents: 100.5,
    pin: '1234'
  });
  assert.equal(floatVal.valid, false);
  assert.ok(floatVal.errors.some(e => e.includes('positive integer minor unit')));
});

test('Transfer Unit: CreateTransferDto strictly validates PIN and unsupported currencies', () => {
  // Invalid currency
  const badCurr = CreateTransferDto.validate({
    beneficiary_id: 'b1',
    currency: 'JPY',
    amount_cents: 1000,
    pin: '1234'
  });
  assert.equal(badCurr.valid, false);
  assert.ok(badCurr.errors.some(e => e.includes("Invalid currency 'JPY'")));

  // Missing PIN
  const missingPin = CreateTransferDto.validate({
    beneficiary_id: 'b1',
    currency: 'USD',
    amount_cents: 1000
  });
  assert.equal(missingPin.valid, false);
  assert.ok(missingPin.errors.some(e => e.includes('pin is required')));

  // Short PIN
  const shortPin = CreateTransferDto.validate({
    beneficiary_id: 'b1',
    currency: 'USD',
    amount_cents: 1000,
    pin: '12'
  });
  assert.equal(shortPin.valid, false);
  assert.ok(shortPin.errors.some(e => e.includes('between 4 and 12 digits')));
});

test('Transfer Unit: CreateTransferDto rejects client-supplied sender identification', () => {
  const spoof = CreateTransferDto.validate({
    userId: 'attacker_user_id',
    beneficiary_id: 'b1',
    currency: 'USD',
    amount_cents: 1000,
    pin: '1234'
  });
  assert.equal(spoof.valid, false);
  assert.ok(spoof.errors.some(e => e.includes('Sender identity must not be supplied')));
});

test('Transfer Unit: Transfer State Machine transitions enforce strict lifecycle rules', () => {
  const service = new TransferService(null, null, null);

  // Valid transitions
  assert.doesNotThrow(() => service.validateStateTransition('PENDING', 'COMPLETED'));
  assert.doesNotThrow(() => service.validateStateTransition('PENDING', 'FAILED'));
  assert.doesNotThrow(() => service.validateStateTransition('PENDING', 'CANCELLED'));
  assert.doesNotThrow(() => service.validateStateTransition('PROCESSING', 'COMPLETED'));

  // Invalid transitions: COMPLETED is terminal in this milestone; partial reversal is blocked
  assert.throws(
    () => service.validateStateTransition('COMPLETED', 'REVERSED'),
    (err) => err.message.includes('INVALID_STATE_TRANSITION')
  );
  assert.throws(
    () => service.validateStateTransition('COMPLETED', 'PENDING'),
    (err) => err.message.includes('INVALID_STATE_TRANSITION')
  );
  assert.throws(
    () => service.validateStateTransition('FAILED', 'COMPLETED'),
    (err) => err.message.includes('INVALID_STATE_TRANSITION')
  );
  assert.throws(
    () => service.validateStateTransition('CANCELLED', 'COMPLETED'),
    (err) => err.message.includes('INVALID_STATE_TRANSITION')
  );
  assert.throws(
    () => service.validateStateTransition('REVERSED', 'COMPLETED'),
    (err) => err.message.includes('INVALID_STATE_TRANSITION')
  );
});

test('Transfer Unit: TransferResponseDto formats entity cleanly with backward compatibility aliases', () => {
  const entity = {
    id: 'tx_uuid_101',
    user_id: 'user_uuid_202',
    beneficiary_id: 'ben_uuid_303',
    source_currency: 'USD',
    target_currency: 'USD',
    source_amount_cents: 10000n,
    fee_cents: 50n,
    target_amount_cents: 10000n,
    exchange_rate: 1.0,
    status: 'COMPLETED',
    reference: 'Invoice #99',
    idempotency_key: 'idem_key_777',
    created_at: new Date('2026-01-01T12:00:00Z'),
    updated_at: new Date('2026-01-01T12:00:00Z')
  };

  const dto = TransferResponseDto.fromEntity(entity, 'Bob Dylan');
  assert.equal(dto.id, 'tx_uuid_101');
  assert.equal(dto.transfer_id, 'tx_uuid_101');
  assert.equal(dto.userId, 'user_uuid_202');
  assert.equal(dto.user_id, 'user_uuid_202');
  assert.equal(dto.beneficiaryName, 'Bob Dylan');
  assert.equal(dto.beneficiary_name, 'Bob Dylan');
  assert.equal(dto.amountCents, '10000');
  assert.equal(dto.amount_cents, 10000);
  assert.equal(dto.feeCents, '50');
  assert.equal(dto.fee_cents, 50);
  assert.equal(dto.currency, 'USD');
  assert.equal(dto.status, 'COMPLETED');
});
