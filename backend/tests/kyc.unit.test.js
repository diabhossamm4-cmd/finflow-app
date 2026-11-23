import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KycStatus,
  KycTier,
  KycDocumentType,
  KYC_TIER_LIMITS,
  resolveKycTier,
  formatMinorUnits
} from '../src/kyc/kyc.constants.js';
import { KycSubmitDto } from '../src/kyc/dto/kyc-submit.dto.js';
import { KycStatusResponseDto } from '../src/kyc/dto/kyc-status-response.dto.js';

test('KYC Unit: Tier Resolution maps statuses safely and never trusts client', () => {
  assert.equal(resolveKycTier(KycStatus.NOT_STARTED), KycTier.UNVERIFIED);
  assert.equal(resolveKycTier(KycStatus.PENDING), KycTier.UNVERIFIED);
  assert.equal(resolveKycTier(KycStatus.REJECTED), KycTier.UNVERIFIED);
  assert.equal(resolveKycTier(null), KycTier.UNVERIFIED);
  assert.equal(resolveKycTier(undefined), KycTier.UNVERIFIED);
  assert.equal(resolveKycTier('UNKNOWN_STATUS'), KycTier.UNVERIFIED);
  assert.equal(resolveKycTier('hacker_tier'), KycTier.UNVERIFIED);

  // Verified & Premium mappings
  assert.equal(resolveKycTier(KycStatus.VERIFIED), KycTier.VERIFIED);
  assert.equal(resolveKycTier('verified'), KycTier.VERIFIED);
  assert.equal(resolveKycTier('  VERIFIED  '), KycTier.VERIFIED);
  assert.equal(resolveKycTier(KycTier.PREMIUM), KycTier.PREMIUM);
});

test('KYC Unit: KYC_TIER_LIMITS are defined in strict integer minor units (BigInt)', () => {
  for (const [tier, currencies] of Object.entries(KYC_TIER_LIMITS)) {
    for (const [curr, config] of Object.entries(currencies)) {
      assert.equal(typeof config.perTransactionLimitCents, 'bigint');
      assert.equal(typeof config.dailyLimitCents, 'bigint');
      assert.equal(typeof config.monthlyLimitCents, 'bigint');
      assert.ok(config.perTransactionLimitCents > 0n);
      assert.ok(config.dailyLimitCents >= config.perTransactionLimitCents);
      assert.ok(config.monthlyLimitCents >= config.dailyLimitCents);
    }
  }

  // Check specific USD thresholds
  assert.equal(KYC_TIER_LIMITS[KycTier.UNVERIFIED].USD.perTransactionLimitCents, 50_000n); // $500
  assert.equal(KYC_TIER_LIMITS[KycTier.UNVERIFIED].USD.dailyLimitCents, 100_000n);         // $1,000
  assert.equal(KYC_TIER_LIMITS[KycTier.UNVERIFIED].USD.monthlyLimitCents, 500_000n);       // $5,000

  assert.equal(KYC_TIER_LIMITS[KycTier.VERIFIED].USD.perTransactionLimitCents, 500_000n); // $5,000
  assert.equal(KYC_TIER_LIMITS[KycTier.VERIFIED].USD.dailyLimitCents, 1_000_000n);        // $10,000
  assert.equal(KYC_TIER_LIMITS[KycTier.VERIFIED].USD.monthlyLimitCents, 5_000_000n);      // $50,000
});

test('KYC Unit: formatMinorUnits handles BigInt minor units accurately without floats', () => {
  assert.equal(formatMinorUnits(10000n), '100.00');
  assert.equal(formatMinorUnits(50n), '0.50');
  assert.equal(formatMinorUnits(5n), '0.05');
  assert.equal(formatMinorUnits(0n), '0.00');
  assert.equal(formatMinorUnits(123456789n), '1234567.89');
  assert.equal(formatMinorUnits(-2500n), '-25.00');
});

test('KYC Unit: KycSubmitDto validates valid document payloads', () => {
  // CamelCase
  const res1 = KycSubmitDto.validate({
    documentType: 'PASSPORT',
    documentNumber: 'A12345678'
  });
  assert.equal(res1.valid, true);
  assert.equal(res1.parsed?.documentType, 'PASSPORT');
  assert.equal(res1.parsed?.documentNumber, 'A12345678');

  // Snake_case (Phase 1 backward compatibility)
  const res2 = KycSubmitDto.validate({
    document_type: 'national_id',
    document_number: 'ID-987654321'
  });
  assert.equal(res2.valid, true);
  assert.equal(res2.parsed?.documentType, 'NATIONAL_ID');
  assert.equal(res2.parsed?.documentNumber, 'ID-987654321');

  // Drivers license
  const res3 = KycSubmitDto.validate({
    documentType: 'DRIVERS_LICENSE',
    documentNumber: 'DL.2026.XYZ'
  });
  assert.equal(res3.valid, true);
  assert.equal(res3.parsed?.documentType, 'DRIVERS_LICENSE');
});

test('KYC Unit: KycSubmitDto strictly rejects invalid or malformed inputs', () => {
  // Null or non-object
  assert.equal(KycSubmitDto.validate(null).valid, false);
  assert.equal(KycSubmitDto.validate('invalid').valid, false);

  // Missing document type
  const r1 = KycSubmitDto.validate({ documentNumber: '12345' });
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some(e => e.includes('documentType')));

  // Unsupported document type
  const r2 = KycSubmitDto.validate({ documentType: 'STUDENT_CARD', documentNumber: '12345' });
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some(e => e.includes('is invalid')));

  // Missing document number
  const r3 = KycSubmitDto.validate({ documentType: 'PASSPORT' });
  assert.equal(r3.valid, false);
  assert.ok(r3.errors.some(e => e.includes('documentNumber')));

  // Too short (< 4 chars)
  const r4 = KycSubmitDto.validate({ documentType: 'PASSPORT', documentNumber: '12' });
  assert.equal(r4.valid, false);
  assert.ok(r4.errors.some(e => e.includes('length must be between')));

  // Invalid characters
  const r5 = KycSubmitDto.validate({ documentType: 'PASSPORT', documentNumber: '12345<script>' });
  assert.equal(r5.valid, false);
  assert.ok(r5.errors.some(e => e.includes('invalid characters')));
});

test('KYC Unit: KycStatusResponseDto masks sensitive document identifiers', () => {
  const limitsMap = {
    USD: {
      perTransactionLimitCents: 50_000n,
      dailyLimitCents: 100_000n,
      monthlyLimitCents: 500_000n,
      currentDailyUsageCents: 10_000n,
      currentMonthlyUsageCents: 20_000n
    }
  };

  const formatted = KycStatusResponseDto.format(
    'VERIFIED',
    KycTier.VERIFIED,
    'PASSPORT',
    'P12345678',
    limitsMap
  );

  // Backward compatibility
  assert.equal(formatted.status, 'VERIFIED');
  assert.equal(formatted.kyc_status, 'VERIFIED');
  assert.equal(formatted.kycStatus, 'VERIFIED');
  assert.equal(formatted.tier, 'VERIFIED');
  assert.equal(formatted.documentType, 'PASSPORT');

  // PII masking check
  assert.notEqual(formatted.documentRefMasked, 'P12345678');
  assert.ok(formatted.documentRefMasked?.startsWith('P*'));
  assert.ok(formatted.documentRefMasked?.endsWith('678'));

  // Limits formatting
  const usdLimits = formatted.limits.USD;
  assert.equal(usdLimits.perTransactionLimitCents, '50000');
  assert.equal(usdLimits.formattedPerTransactionLimit, '500.00');
  assert.equal(usdLimits.dailyLimitCents, '100000');
  assert.equal(usdLimits.formattedDailyLimit, '1000.00');
  assert.equal(usdLimits.currentDailyUsageCents, '10000');
  assert.equal(usdLimits.remainingDailyCents, '90000');
  assert.equal(usdLimits.formattedRemainingDaily, '900.00');
});
