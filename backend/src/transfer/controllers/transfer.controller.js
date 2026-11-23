import { TransferService } from '../services/transfer.service.js';

/**
 * Transfer Controller (ESM JS)
 * Handles authenticated money transfers and history:
 * POST /api/transfers
 * GET /api/transfers
 * GET /api/transfers/:id
 */
export class TransferController {
  constructor(transferService) {
    this.transferService = transferService;
  }

  /**
   * Executes atomic money transfer with idempotency protection and PIN verification.
   */
  async transfer(body, req = {}) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const idempotencyKey =
      req.headers?.['idempotency-key'] ||
      req.headers?.['Idempotency-Key'] ||
      body?.idempotencyKey ||
      body?.idempotency_key;

    return this.transferService.executeTransfer(req.user.sub, body, idempotencyKey);
  }

  /**
   * Retrieves transfer history for the authenticated user.
   */
  async list(req = {}) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const limit = req.query?.limit ? parseInt(req.query.limit, 10) : 50;
    const offset = req.query?.offset ? parseInt(req.query.offset, 10) : 0;

    return this.transferService.listTransfers(req.user.sub, limit, offset);
  }

  /**
   * Retrieves a single transfer by ID, strictly enforcing user ownership.
   */
  async getById(id, req = {}) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    return this.transferService.getTransferById(req.user.sub, id);
  }
}
