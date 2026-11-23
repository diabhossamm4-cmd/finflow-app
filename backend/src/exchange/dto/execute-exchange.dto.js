/**
 * Execute Exchange Request DTO (ESM executable)
 */
export class ExecuteExchangeDto {
  static validate(data) {
    const errors = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    const quoteIdRaw = data.quoteId || data.quote_id;

    if (!quoteIdRaw || typeof quoteIdRaw !== 'string' || quoteIdRaw.trim().length === 0) {
      errors.push('quoteId is required');
    } else {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(quoteIdRaw.trim())) {
        errors.push('quoteId must be a valid UUID');
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      errors: [],
      parsed: {
        quoteId: quoteIdRaw.trim()
      }
    };
  }
}
