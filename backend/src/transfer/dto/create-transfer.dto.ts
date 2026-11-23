import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CURRENCIES } from '../../ledger/ledger.constants.js';

/**
 * Deterministic transfer fee calculation.
 * Rule: 0.5% (50 basis points) platform fee with 50 minor units ($0.50) minimum, half-up integer rounding.
 * Zero floating-point arithmetic.
 */
export function calculateTransferFee(amountCents: bigint): bigint {
  const rawFee = (amountCents * 50n + 5000n) / 10000n;
  return rawFee > 50n ? rawFee : 50n;
}

/**
 * DTO for creating a new money transfer.
 * Preserves Phase 1 contract compatibility (both snake_case and camelCase).
 */
export class CreateTransferDto {
  @ApiProperty({
    description: 'Beneficiary UUID registered under the user account',
    example: 'c200e542-2574-4b20-8aed-6b3672fdb183',
    format: 'uuid'
  })
  beneficiaryId!: string;

  @ApiProperty({
    description: 'Transfer currency matching beneficiary currency',
    enum: ['USD', 'EUR', 'EGP', 'GBP'],
    example: 'USD'
  })
  currency!: string;

  @ApiProperty({
    description: 'Amount in minor units (cents/piasters) as string or integer',
    example: '10000'
  })
  amountCents!: bigint;

  @ApiProperty({
    description: 'User 4-digit security PIN set during registration',
    example: '1234'
  })
  pin!: string;

  @ApiPropertyOptional({
    description: 'Optional transfer reference or memo (max 100 characters)',
    example: 'Dinner Split'
  })
  reference?: string;

  static validate(data: any): {
    valid: boolean;
    errors: string[];
    parsed?: {
      beneficiaryId: string;
      currency: string;
      amountCents: bigint;
      pin: string;
      reference: string;
    };
  } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    // Beneficiary ID validation
    const benIdRaw = data.beneficiaryId || data.beneficiary_id;
    if (!benIdRaw || typeof benIdRaw !== 'string' || benIdRaw.trim().length === 0) {
      errors.push('beneficiary_id is required');
    }

    // Currency validation
    const currencyRaw = data.currency;
    if (!currencyRaw || typeof currencyRaw !== 'string' || currencyRaw.trim().length === 0) {
      errors.push('currency is required');
    }
    const currency = currencyRaw ? String(currencyRaw).toUpperCase().trim() : '';
    if (currency && !CURRENCIES.includes(currency)) {
      errors.push(`Invalid currency '${currency}'. Supported: ${CURRENCIES.join(', ')}`);
    }

    // Amount validation (integer minor units, strictly > 0, no floats)
    const amountRaw = data.amountCents !== undefined ? data.amountCents : (data.amount_cents !== undefined ? data.amount_cents : data.amount);
    let amountBig = 0n;

    if (amountRaw === undefined || amountRaw === null) {
      errors.push('amount_cents is required');
    } else {
      const amountStr = String(amountRaw).trim();
      if (!/^\d+$/.test(amountStr)) {
        errors.push('amount_cents must be a positive integer minor unit (no floats or negative values)');
      } else {
        try {
          amountBig = BigInt(amountStr);
          if (amountBig <= 0n) {
            errors.push('amount_cents must be strictly greater than 0');
          }
        } catch {
          errors.push('amount_cents is not a valid integer representation');
        }
      }
    }

    // PIN validation
    const pinRaw = data.pin;
    if (!pinRaw || (typeof pinRaw !== 'string' && typeof pinRaw !== 'number')) {
      errors.push('pin is required');
    }
    const pin = pinRaw !== undefined && pinRaw !== null ? String(pinRaw).trim() : '';
    if (pin && (pin.length < 4 || pin.length > 12)) {
      errors.push('pin must be between 4 and 12 digits');
    }

    // Reference validation (optional, max 100 characters)
    let reference = 'Transfer';
    if (data.reference !== undefined && data.reference !== null) {
      const refTrimmed = String(data.reference).trim();
      if (refTrimmed.length > 100) {
        errors.push('reference must not exceed 100 characters');
      } else if (refTrimmed.length > 0) {
        reference = refTrimmed;
      }
    }

    // Security: reject client-supplied sender identification
    if (data.userId !== undefined || data.user_id !== undefined || data.senderId !== undefined) {
      errors.push('Sender identity must not be supplied in request body; sender is derived from authenticated session');
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      errors: [],
      parsed: {
        beneficiaryId: String(benIdRaw).trim(),
        currency,
        amountCents: amountBig,
        pin,
        reference
      }
    };
  }
}
