/**
 * Exchange Controller (ESM executable)
 */
export class ExchangeController {
  constructor(exchangeService) {
    this.exchangeService = exchangeService;
  }

  /**
   * Retrieves mid-market exchange rates.
   */
  async getRates() {
    return this.exchangeService.getRates();
  }

  /**
   * Creates a deterministic 60-second exchange quote.
   */
  async createQuote(body, req = {}) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.exchangeService.createQuote(req.user.sub, body);
  }

  /**
   * Executes atomic exchange transaction against quote.
   */
  async executeExchange(body, req = {}) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const idempotencyKey =
      req.headers?.['idempotency-key'] ||
      req.headers?.['Idempotency-Key'] ||
      body?.idempotencyKey;

    return this.exchangeService.executeExchange(req.user.sub, body, idempotencyKey);
  }
}
