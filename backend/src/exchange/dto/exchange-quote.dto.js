import { CURRENCIES } from '../../ledger/ledger.constants.js';

/**
 * Exchange Quote Request DTO (ESM executable)
 */
export class ExchangeQuoteDto {
  static validate(data) {
    const errors = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    const fromRaw = data.fromCurrency || data.from_currency;
    const toRaw = data.toCurrency || data.to_currency;
    const amountRaw = data.sourceAmountCents !== undefined ? data.sourceAmountCents : (data.source_amount_cents !== undefined ? data.source_amount_cents : data.amount);

    if (!fromRaw || typeof fromRaw !== 'string') {
      errors.push('fromCurrency is required');
    }
    if (!toRaw || typeof toRaw !== 'string') {
      errors.push('toCurrency is required');
    }

    const from = fromRaw ? String(fromRaw).toUpperCase().trim() : '';
    const to = toRaw ? String(toRaw).toUpperCase().trim() : '';

    if (from && !CURRENCIES.includes(from)) {
      errors.push(`Invalid source currency '${from}'. Supported: ${CURRENCIES.join(', ')}`);
    }
    if (to && !CURRENCIES.includes(to)) {
      errors.push(`Invalid target currency '${to}'. Supported: ${CURRENCIES.join(', ')}`);
    }
    if (from && to && from === to) {
      errors.push('Source and target currencies must differ');
    }

    let amountBig = 0n;
    if (amountRaw === undefined || amountRaw === null) {
      errors.push('sourceAmountCents is required');
    } else {
      const amountStr = String(amountRaw).trim();
      if (!/^\d+$/.test(amountStr)) {
        errors.push('sourceAmountCents must be a positive integer minor unit (no floats or negative numbers)');
      } else {
        try {
          amountBig = BigInt(amountStr);
          if (amountBig <= 0n) {
            errors.push('sourceAmountCents must be strictly greater than 0');
          }
        } catch {
          errors.push('sourceAmountCents is not a valid integer representation');
        }
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      errors: [],
      parsed: {
        fromCurrency: from,
        toCurrency: to,
        sourceAmountCents: amountBig
      }
    };
  }
}
