import { ApiProperty } from '@nestjs/swagger';
import { CURRENCIES } from '../../ledger/ledger.constants.js';

/**
 * Deposit Request DTO
 */
export class DepositDto {
  @ApiProperty({
    description: 'Supported currency code (USD, EUR, EGP, GBP)',
    enum: CURRENCIES,
    example: 'USD',
    required: true
  })
  currency!: string;

  @ApiProperty({
    description: 'Deposit amount in positive integer minor units (e.g. 100000 = $1,000.00)',
    example: '100000',
    required: true
  })
  amountCents!: string | number | bigint;

  @ApiProperty({
    description: 'Optional snake_case alias for amountCents',
    example: '100000',
    required: false
  })
  amount_cents?: string | number | bigint;

  idempotencyKey?: string;

  static validate(data: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    // Currency validation
    if (!data.currency || typeof data.currency !== 'string') {
      errors.push('Currency is required');
    } else if (!CURRENCIES.includes(data.currency.toUpperCase())) {
      errors.push(`Invalid currency '${data.currency}'. Supported currencies: ${CURRENCIES.join(', ')}`);
    }

    // AmountCents validation (Strict Integer Minor Units, No Floats)
    const amountRaw = data.amountCents !== undefined ? data.amountCents : data.amount_cents;
    if (amountRaw === undefined || amountRaw === null) {
      errors.push('amountCents is required');
    } else {
      const amountStr = String(amountRaw).trim();

      // Check if it's a valid non-negative integer string
      if (!/^\d+$/.test(amountStr)) {
        errors.push('amountCents must be a positive integer minor unit (no floats, fractions, or negative numbers)');
      } else {
        try {
          const bigAmount = BigInt(amountStr);
          if (bigAmount <= 0n) {
            errors.push('amountCents must be strictly greater than 0');
          }
        } catch {
          errors.push('amountCents is not a valid integer representation');
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }
}
