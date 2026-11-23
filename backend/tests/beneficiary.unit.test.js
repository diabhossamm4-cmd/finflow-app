import test from 'node:test';
import assert from 'node:assert/strict';
import { CreateBeneficiaryDto } from '../src/beneficiary/dto/create-beneficiary.dto.js';
import { UpdateBeneficiaryDto } from '../src/beneficiary/dto/update-beneficiary.dto.js';
import { BeneficiaryResponseDto } from '../src/beneficiary/dto/beneficiary-response.dto.js';
import { maskAccountIdentifier } from '../src/beneficiary/services/beneficiary.service.js';

test('Beneficiary Unit: CreateBeneficiaryDto validates valid inputs correctly', () => {
  const result = CreateBeneficiaryDto.validate({
    name: 'Alice Johnson',
    type: 'BANK',
    accountIdentifier: 'US1234567890123456',
    currency: 'USD',
    country: 'USA',
    bankName: 'JPMorgan Chase'
  });

  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.parsed.name, 'Alice Johnson');
  assert.equal(result.parsed.type, 'BANK');
  assert.equal(result.parsed.accountIdentifier, 'US1234567890123456');
  assert.equal(result.parsed.currency, 'USD');
  assert.equal(result.parsed.country, 'USA');
  assert.equal(result.parsed.bankName, 'JPMorgan Chase');
});

test('Beneficiary Unit: CreateBeneficiaryDto supports Phase 1 snake_case fields and default fallbacks', () => {
  const result = CreateBeneficiaryDto.validate({
    name: 'Ahmed Hassan',
    account_identifier: 'EG990001000200030004',
    currency: 'egp'
  });

  assert.equal(result.valid, true);
  assert.equal(result.parsed.currency, 'EGP');
  assert.equal(result.parsed.type, 'BANK');
  assert.equal(result.parsed.country, 'EGY');
  assert.equal(result.parsed.bankName, 'Bank');
  assert.equal(result.parsed.accountIdentifier, 'EG990001000200030004');
});

test('Beneficiary Unit: CreateBeneficiaryDto rejects invalid or missing names', () => {
  const missing = CreateBeneficiaryDto.validate({
    accountIdentifier: '123456',
    currency: 'USD'
  });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.some(e => e.includes('name is required')));

  const tooShort = CreateBeneficiaryDto.validate({
    name: 'A',
    accountIdentifier: '123456',
    currency: 'USD'
  });
  assert.equal(tooShort.valid, false);
  assert.ok(tooShort.errors.some(e => e.includes('between 2 and 100 characters')));

  const blank = CreateBeneficiaryDto.validate({
    name: '    ',
    accountIdentifier: '123456',
    currency: 'USD'
  });
  assert.equal(blank.valid, false);
});

test('Beneficiary Unit: CreateBeneficiaryDto rejects invalid account identifiers', () => {
  const missing = CreateBeneficiaryDto.validate({
    name: 'John Doe',
    currency: 'USD'
  });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.some(e => e.includes('accountIdentifier is required')));

  const tooShort = CreateBeneficiaryDto.validate({
    name: 'John Doe',
    accountIdentifier: '12',
    currency: 'USD'
  });
  assert.equal(tooShort.valid, false);
  assert.ok(tooShort.errors.some(e => e.includes('between 3 and 50 characters')));
});

test('Beneficiary Unit: CreateBeneficiaryDto rejects unsupported currencies', () => {
  const invalidCurr = CreateBeneficiaryDto.validate({
    name: 'John Doe',
    accountIdentifier: '12345678',
    currency: 'JPY'
  });
  assert.equal(invalidCurr.valid, false);
  assert.ok(invalidCurr.errors.some(e => e.includes("Invalid currency 'JPY'")));
});

test('Beneficiary Unit: CreateBeneficiaryDto validates beneficiary type', () => {
  const internal = CreateBeneficiaryDto.validate({
    name: 'Internal Bob',
    type: 'internal',
    accountIdentifier: 'usr_wallet_12345',
    currency: 'EUR'
  });
  assert.equal(internal.valid, true);
  assert.equal(internal.parsed.type, 'INTERNAL');
  assert.equal(internal.parsed.bankName, null);

  const invalidType = CreateBeneficiaryDto.validate({
    name: 'Invalid Type',
    type: 'CRYPTO',
    accountIdentifier: '0x123456',
    currency: 'USD'
  });
  assert.equal(invalidType.valid, false);
  assert.ok(invalidType.errors.some(e => e.includes("Invalid beneficiary type 'CRYPTO'")));
});

test('Beneficiary Unit: CreateBeneficiaryDto rejects client-supplied userId security spoofing', () => {
  const spoofAttempt = CreateBeneficiaryDto.validate({
    userId: '88888888-8888-8888-8888-888888888888',
    name: 'Hacker Spoof',
    accountIdentifier: '12345678',
    currency: 'USD'
  });
  assert.equal(spoofAttempt.valid, false);
  assert.ok(spoofAttempt.errors.some(e => e.includes('userId must not be provided')));
});

test('Beneficiary Unit: UpdateBeneficiaryDto validates mutable updates and blocks immutable fields', () => {
  const validUpdate = UpdateBeneficiaryDto.validate({
    name: 'Alice J. Smith',
    bankName: 'Citibank N.A.',
    country: 'USA'
  });
  assert.equal(validUpdate.valid, true);
  assert.equal(validUpdate.parsed.name, 'Alice J. Smith');
  assert.equal(validUpdate.parsed.bankName, 'Citibank N.A.');
  assert.equal(validUpdate.parsed.country, 'USA');

  // Attempting to modify immutable routing or ownership fields
  const immutableAttempt = UpdateBeneficiaryDto.validate({
    name: 'Changed Name',
    currency: 'EUR',
    accountIdentifier: 'NEW_ACCOUNT_123',
    userId: 'other_user'
  });
  assert.equal(immutableAttempt.valid, false);
  assert.ok(immutableAttempt.errors.some(e => e.includes("Field 'currency' is immutable")));
  assert.ok(immutableAttempt.errors.some(e => e.includes("Field 'accountIdentifier' is immutable")));
  assert.ok(immutableAttempt.errors.some(e => e.includes("Field 'userId' is immutable")));

  // Empty update
  const emptyUpdate = UpdateBeneficiaryDto.validate({});
  assert.equal(emptyUpdate.valid, false);
  assert.ok(emptyUpdate.errors.some(e => e.includes('At least one mutable field')));
});

test('Beneficiary Unit: maskAccountIdentifier masks sensitive identifiers correctly', () => {
  assert.equal(maskAccountIdentifier('US1234567890'), '********7890');
  assert.equal(maskAccountIdentifier('EG112233445566'), '**********5566');
  assert.equal(maskAccountIdentifier('1234'), '****');
  assert.equal(maskAccountIdentifier('12'), '****');
  assert.equal(maskAccountIdentifier(''), '');
});

test('Beneficiary Unit: BeneficiaryResponseDto serializes entity cleanly with compatibility aliases', () => {
  const entity = {
    id: 'b123',
    user_id: 'u456',
    name: 'Sarah Connor',
    type: 'BANK',
    account_identifier: 'GB99BARC20202012345678',
    country: 'GBR',
    currency: 'GBP',
    bank_name: 'Barclays Bank',
    status: 'ACTIVE',
    created_at: new Date('2026-01-01T00:00:00Z'),
    updated_at: new Date('2026-01-02T00:00:00Z')
  };

  const dto = BeneficiaryResponseDto.fromEntity(entity);
  assert.equal(dto.id, 'b123');
  assert.equal(dto.userId, 'u456');
  assert.equal(dto.user_id, 'u456');
  assert.equal(dto.accountIdentifier, 'GB99BARC20202012345678');
  assert.equal(dto.account_identifier, 'GB99BARC20202012345678');
  assert.equal(dto.bankName, 'Barclays Bank');
  assert.equal(dto.bank_name, 'Barclays Bank');
  assert.equal(dto.status, 'ACTIVE');
});
