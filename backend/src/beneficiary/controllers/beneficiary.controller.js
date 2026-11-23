import { BeneficiaryService } from '../services/beneficiary.service.js';

/**
 * Beneficiary Controller (ESM JS)
 * Handles authenticated CRUD endpoints for user beneficiaries:
 * GET /api/beneficiaries
 * POST /api/beneficiaries
 * GET /api/beneficiaries/:id
 * PATCH /api/beneficiaries/:id
 * DELETE /api/beneficiaries/:id
 */
export class BeneficiaryController {
  constructor(beneficiaryService) {
    this.beneficiaryService = beneficiaryService;
  }

  /**
   * Lists all active beneficiaries for the authenticated user.
   */
  async list(req) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.beneficiaryService.listBeneficiaries(req.user.sub);
  }

  /**
   * Retrieves a single beneficiary by ID, strictly enforcing user ownership.
   */
  async getById(id, req) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.beneficiaryService.getBeneficiaryById(req.user.sub, id);
  }

  /**
   * Creates a new beneficiary for the authenticated user.
   */
  async create(body, req) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.beneficiaryService.createBeneficiary(req.user.sub, body);
  }

  /**
   * Updates mutable fields of an authenticated user's beneficiary.
   */
  async update(id, body, req) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.beneficiaryService.updateBeneficiary(req.user.sub, id, body);
  }

  /**
   * Soft deletes (deactivates) an authenticated user's beneficiary.
   */
  async delete(id, req) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.beneficiaryService.deleteBeneficiary(req.user.sub, id);
  }
}
