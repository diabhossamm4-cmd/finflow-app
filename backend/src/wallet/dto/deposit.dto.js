import { CURRENCIES } from '../../ledger/ledger.constants.js';

/**
 * Deposit Request DTO (ESM executable)
 */
export class DepositDto {
  static validate(data) {
    const errors = [];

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
    if (data.amountCents === undefined || data.amountCents === null) {
      errors.push('amountCents is required');
    } else {
      const amountStr = String(data.amountCents).trim();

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
