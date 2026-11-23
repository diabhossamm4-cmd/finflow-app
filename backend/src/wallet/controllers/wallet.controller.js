/**
 * Wallet Controller (ESM executable)
 */
export class WalletController {
  constructor(walletService) {
    this.walletService = walletService;
  }

  /**
   * Retrieves user wallet and currency balances.
   */
  async getWallet(req) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.walletService.getWallet(req.user.sub);
  }

  /**
   * Executes atomic deposit into user wallet.
   */
  async deposit(body, req = {}) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const idempotencyKey =
      req.headers?.['idempotency-key'] ||
      req.headers?.['Idempotency-Key'] ||
      body?.idempotencyKey;

    return this.walletService.deposit(req.user.sub, body, idempotencyKey);
  }
}
