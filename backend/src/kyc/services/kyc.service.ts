import { KycLimitService } from './kyc-limit.service.js';
import { KycSubmitDto } from '../dto/kyc-submit.dto.js';
import { KycStatusResponseDto } from '../dto/kyc-status-response.dto.js';
import { KycStatus, resolveKycTier } from '../kyc.constants.js';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';

export class KycService {
  constructor(
    private readonly pool: any,
    private readonly kycLimitService: KycLimitService,
    private readonly logger: StructuredLogger = new StructuredLogger()
  ) {
    this.logger.setContext('KycService');
  }

  /**
   * Retrieves KYC status and real-time transaction limit usage.
   * Backward-compatible with Phase 1 GET /api/kyc/status ({ status }).
   */
  async getStatus(userId: string): Promise<any> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const res = await this.pool.query(
      `SELECT id, full_name, email, kyc_status, kyc_document_type, kyc_document_ref, updated_at
       FROM users
       WHERE id = $1;`,
      [userId]
    );

    if (res.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: User not found');
      err.statusCode = 404;
      throw err;
    }

    const user = res.rows[0];
    const { tier, limits } = await this.kycLimitService.getUserLimitsAndUsage(userId);

    return KycStatusResponseDto.format(
      user.kyc_status,
      tier,
      user.kyc_document_type,
      user.kyc_document_ref,
      limits
    );
  }

  /**
   * Submits KYC verification documents and updates user status to VERIFIED.
   * Backward-compatible with Phase 1 POST /api/kyc/submit.
   */
  async submitKyc(userId: string, body: any): Promise<any> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    // 1. Validate submission payload
    const validation = KycSubmitDto.validate(body);
    if (!validation.valid || !validation.parsed) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const { documentType, documentNumber } = validation.parsed;

    // Mask document number for privacy & PCI/PII compliance
    const maskedNumber =
      documentNumber.length > 4
        ? documentNumber.slice(0, 1) + '*'.repeat(Math.max(documentNumber.length - 4, 3)) + documentNumber.slice(-3)
        : '****';

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      // Lock user row
      const userRes = await client.query(
        `SELECT id, email, kyc_status FROM users WHERE id = $1 FOR UPDATE;`,
        [userId]
      );

      if (userRes.rows.length === 0) {
        const err: any = new Error('NOT_FOUND: User not found');
        err.statusCode = 404;
        throw err;
      }

      // Update user KYC status to VERIFIED
      const updateRes = await client.query(
        `UPDATE users
         SET kyc_status = 'VERIFIED',
             kyc_document_type = $1,
             kyc_document_ref = $2,
             updated_at = NOW()
         WHERE id = $3
         RETURNING id, full_name, email, kyc_status, kyc_document_type, updated_at;`,
        [documentType, documentNumber, userId]
      );

      const updatedUser = updateRes.rows[0];

      // Insert Audit Log entry
      await client.query(
        `INSERT INTO audit_logs (id, user_id, action, payload, timestamp)
         VALUES (gen_random_uuid(), $1, 'KYC_SUBMITTED', $2, NOW());`,
        [
          userId,
          JSON.stringify({
            documentType,
            documentNumberMasked: maskedNumber,
            previousStatus: userRes.rows[0].kyc_status,
            newStatus: KycStatus.VERIFIED
          })
        ]
      );

      // In-app Notification for KYC Approval
      await client.query(
        `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
         VALUES (
           gen_random_uuid(),
           $1,
           $2,
           'SECURITY',
           'KYC Verification Approved',
           'Your identity verification has been approved. Your account limits have been upgraded to Tier 2 ($10,000.00 / day).',
           $3,
           false,
           NOW()
         )
         ON CONFLICT (user_id, event_key) DO NOTHING;`,
        [
          userId,
          `kyc_verified_${userId}`,
          JSON.stringify({ documentType, kycStatus: KycStatus.VERIFIED, tier: 2 })
        ]
      );

      await client.query('COMMIT;');

      this.logger.log(`User ${userId} successfully verified KYC with ${documentType}`, 'KycService');

      return {
        status: KycStatus.VERIFIED,
        kyc_status: KycStatus.VERIFIED,
        kycStatus: KycStatus.VERIFIED,
        tier: resolveKycTier(KycStatus.VERIFIED),
        message: 'Simulated KYC verification approved',
        documentType: updatedUser.kyc_document_type,
        updatedAt: updatedUser.updated_at
      };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Administrative helper to update KYC status for testing or manual review.
   */
  async adminUpdateStatus(userId: string, newStatus: string, notes?: string): Promise<any> {
    const validStatuses = [KycStatus.NOT_STARTED, KycStatus.PENDING, KycStatus.VERIFIED, KycStatus.REJECTED];
    const cleanStatus = String(newStatus).toUpperCase().trim();

    if (!validStatuses.includes(cleanStatus as any)) {
      const err: any = new Error(`BAD_REQUEST: Invalid KYC status '${newStatus}'`);
      err.statusCode = 400;
      throw err;
    }

    const updateRes = await this.pool.query(
      `UPDATE users
       SET kyc_status = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING id, email, kyc_status, updated_at;`,
      [cleanStatus, userId]
    );

    if (updateRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: User not found');
      err.statusCode = 404;
      throw err;
    }

    await this.pool.query(
      `INSERT INTO audit_logs (id, user_id, action, payload, timestamp)
       VALUES (gen_random_uuid(), $1, 'KYC_STATUS_UPDATED', $2, NOW());`,
      [userId, JSON.stringify({ newStatus: cleanStatus, notes: notes || null })]
    );

    // In-app Notification for admin status changes
    if (cleanStatus === KycStatus.VERIFIED) {
      await this.pool.query(
        `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
         VALUES (
           gen_random_uuid(),
           $1,
           $2,
           'SECURITY',
           'KYC Verification Approved',
           'Your identity verification has been approved. Your account limits have been upgraded to Tier 2 ($10,000.00 / day).',
           $3,
           false,
           NOW()
         )
         ON CONFLICT (user_id, event_key) DO NOTHING;`,
        [userId, `kyc_admin_verified_${userId}_${Date.now()}`, JSON.stringify({ kycStatus: cleanStatus, notes: notes || null })]
      ).catch(() => {});
    } else if (cleanStatus === KycStatus.REJECTED) {
      await this.pool.query(
        `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
         VALUES (
           gen_random_uuid(),
           $1,
           $2,
           'SECURITY',
           'KYC Verification Rejected',
           $3,
           $4,
           false,
           NOW()
         )
         ON CONFLICT (user_id, event_key) DO NOTHING;`,
        [
          userId,
          `kyc_rejected_${userId}_${Date.now()}`,
          `Your identity verification could not be approved: ${notes || 'Please verify your document details and resubmit.'}`,
          JSON.stringify({ kycStatus: cleanStatus, notes: notes || null })
        ]
      ).catch(() => {});
    }

    return {
      status: cleanStatus,
      kyc_status: cleanStatus,
      tier: resolveKycTier(cleanStatus),
      updatedAt: updateRes.rows[0].updated_at
    };
  }
}
