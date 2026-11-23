export class KycController {
  constructor(kycService) {
    this.kycService = kycService;
  }

  /**
   * GET /api/kyc/status
   * Retrieves KYC status, tier, document type, and real-time transaction limit usage.
   */
  async getStatus(req) {
    const userId = req.user?.sub;
    if (!userId) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.kycService.getStatus(userId);
  }

  /**
   * POST /api/kyc/submit
   * Submits document verification payload and transitions user to VERIFIED.
   */
  async submitKyc(body, req) {
    const userId = req.user?.sub;
    if (!userId) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.kycService.submitKyc(userId, body);
  }
}
