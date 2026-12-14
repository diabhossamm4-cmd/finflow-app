import { AuditService } from '../../common/audit/audit.service.js';
import { CreateBeneficiaryDto } from '../dto/create-beneficiary.dto.js';
import { UpdateBeneficiaryDto } from '../dto/update-beneficiary.dto.js';
import { BeneficiaryResponseDto } from '../dto/beneficiary-response.dto.js';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';

/**
 * Utility to mask account identifiers for safe structured logging.
 * Example: 'EG1234567890' -> '********7890'
 */
export function maskAccountIdentifier(identifier: string): string {
  if (!identifier) return '';
  const trimmed = String(identifier).trim();
  if (trimmed.length <= 4) return '****';
  return '*'.repeat(trimmed.length - 4) + trimmed.slice(-4);
}

/**
 * Production Beneficiary Service
 * Enforces authenticated ownership, database-level uniqueness, zero IDOR vulnerability,
 * soft-delete semantics, and safe audit logging.
 */
export class BeneficiaryService {
  constructor(
    private readonly pool: any,
    private readonly logger: StructuredLogger = new StructuredLogger()
  ) {
    this.logger.setContext('BeneficiaryService');
  }

  /**
   * Retrieves all active beneficiaries for the authenticated user.
   */
  async listBeneficiaries(userId: string): Promise<{ beneficiaries: BeneficiaryResponseDto[] }> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const res = await this.pool.query(
      `SELECT * FROM beneficiaries
       WHERE user_id = $1 AND status = 'ACTIVE'
       ORDER BY created_at DESC;`,
      [userId]
    );

    const beneficiaries = res.rows.map((row: any) => BeneficiaryResponseDto.fromEntity(row));
    return { beneficiaries };
  }

  /**
   * Retrieves a single beneficiary by ID, strictly enforcing user ownership.
   */
  async getBeneficiaryById(userId: string, beneficiaryId: string): Promise<{ beneficiary: BeneficiaryResponseDto }> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    if (!beneficiaryId || typeof beneficiaryId !== 'string') {
      const err: any = new Error('VALIDATION_ERROR: beneficiaryId is required');
      err.statusCode = 400;
      throw err;
    }

    const res = await this.pool.query(
      `SELECT * FROM beneficiaries
       WHERE id = $1 AND user_id = $2;`,
      [beneficiaryId, userId]
    );

    if (res.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Beneficiary not found');
      err.statusCode = 404;
      throw err;
    }

    return { beneficiary: BeneficiaryResponseDto.fromEntity(res.rows[0]) };
  }

  /**
   * Creates a new beneficiary with database-level uniqueness protection.
   */
  async createBeneficiary(userId: string, body: any): Promise<{ beneficiary: BeneficiaryResponseDto }> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    // 1. DTO Validation
    const validation = CreateBeneficiaryDto.validate(body);
    if (!validation.valid || !validation.parsed) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const { name, type, accountIdentifier, currency, country, bankName } = validation.parsed;

    this.logger.log(
      `Creating beneficiary: "${name}" (${type}, ${maskAccountIdentifier(accountIdentifier)}, ${currency}) for user ${userId}`,
      'BeneficiaryService'
    );

    const client = await this.pool.connect();
    const auditService = new AuditService(this.pool);
    try {
      await client.query('BEGIN;');
      // 2. Check for existing record under (userId, accountIdentifier, currency)
      const existingRes = await client.query(
        `SELECT * FROM beneficiaries
         WHERE user_id = $1 AND account_identifier = $2 AND currency = $3 FOR UPDATE;`,
        [userId, accountIdentifier, currency]
      );

      if (existingRes.rows.length > 0) {
        const existing = existingRes.rows[0];

        if (existing.status === 'ACTIVE') {
          const err: any = new Error('CONFLICT: Beneficiary already exists for this currency and account identifier');
          err.statusCode = 409;
          throw err;
        }

        // If previously soft-deleted, reactivate and update fields
        const reactivatedRes = await client.query(
          `UPDATE beneficiaries
           SET name = $1, type = $2, bank_name = $3, country = $4, status = 'ACTIVE', updated_at = NOW()
           WHERE id = $5 AND user_id = $6
           RETURNING *;`,
          [name, type, bankName, country, existing.id, userId]
        );

        await auditService.log({ userId, action: 'BENEFICIARY_REACTIVATED', payload: { beneficiaryId: existing.id } }, client);
        await client.query('COMMIT;');
        this.logger.log(`Reactivated previously inactive beneficiary: ${existing.id}`, 'BeneficiaryService');
        return { beneficiary: BeneficiaryResponseDto.fromEntity(reactivatedRes.rows[0]) };
      }

      const insertRes = await client.query(
        `INSERT INTO beneficiaries (
           id, user_id, name, type, account_identifier, country, currency, bank_name, status, created_at, updated_at
         ) VALUES (
           gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, 'ACTIVE', NOW(), NOW()
         ) RETURNING *;`,
        [userId, name, type, accountIdentifier, country, currency, bankName]
      );

      const created = insertRes.rows[0];
      await auditService.log({ userId, action: 'BENEFICIARY_CREATED', payload: { beneficiaryId: created.id } }, client);
      await client.query('COMMIT;');
      this.logger.log(`Created beneficiary ${created.id} for user ${userId}`, 'BeneficiaryService');
      return { beneficiary: BeneficiaryResponseDto.fromEntity(created) };
    } catch (err: any) {
      await client.query('ROLLBACK;');
      if (err.code === '23505') {
        // Unique constraint violation (race condition / concurrent duplicate request)
        const conflictErr: any = new Error('CONFLICT: Beneficiary already exists for this currency and account identifier');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Updates mutable fields of an existing beneficiary. Ownership and financial fields are immutable.
   */
  async updateBeneficiary(userId: string, beneficiaryId: string, body: any): Promise<{ beneficiary: BeneficiaryResponseDto }> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    if (!beneficiaryId || typeof beneficiaryId !== 'string') {
      const err: any = new Error('VALIDATION_ERROR: beneficiaryId is required');
      err.statusCode = 400;
      throw err;
    }

    // 1. DTO Validation
    const validation = UpdateBeneficiaryDto.validate(body);
    if (!validation.valid || !validation.parsed) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    // 2. Verify existence and ownership
    const checkRes = await this.pool.query(
      `SELECT * FROM beneficiaries WHERE id = $1 AND user_id = $2;`,
      [beneficiaryId, userId]
    );

    if (checkRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Beneficiary not found');
      err.statusCode = 404;
      throw err;
    }

    // 3. Dynamic UPDATE construction
    const updates: string[] = [];
    const values: any[] = [];
    let paramIdx = 1;

    const { name, bankName, country, status } = validation.parsed;

    if (name !== undefined) {
      updates.push(`name = $${paramIdx++}`);
      values.push(name);
    }
    if (bankName !== undefined) {
      updates.push(`bank_name = $${paramIdx++}`);
      values.push(bankName);
    }
    if (country !== undefined) {
      updates.push(`country = $${paramIdx++}`);
      values.push(country);
    }
    if (status !== undefined) {
      updates.push(`status = $${paramIdx++}`);
      values.push(status);
    }

    updates.push(`updated_at = NOW()`);

    values.push(beneficiaryId);
    const idParam = `$${paramIdx++}`;
    values.push(userId);
    const userParam = `$${paramIdx++}`;

    const updateQuery = `
      UPDATE beneficiaries
      SET ${updates.join(', ')}
      WHERE id = ${idParam} AND user_id = ${userParam}
      RETURNING *;
    `;

    const updateRes = await this.pool.query(updateQuery, values);
    const updated = updateRes.rows[0];

    this.logger.log(`Updated beneficiary ${beneficiaryId} for user ${userId}`, 'BeneficiaryService');
    return { beneficiary: BeneficiaryResponseDto.fromEntity(updated) };
  }

  /**
   * Soft deletes a beneficiary by setting status = 'INACTIVE'.
   * Preserves historical ledger and transfer foreign key associations.
   */
  async deleteBeneficiary(userId: string, beneficiaryId: string): Promise<{ success: boolean }> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    if (!beneficiaryId || typeof beneficiaryId !== 'string') {
      const err: any = new Error('VALIDATION_ERROR: beneficiaryId is required');
      err.statusCode = 400;
      throw err;
    }

    // Check ownership first
    const checkRes = await this.pool.query(
      `SELECT id, status FROM beneficiaries WHERE id = $1 AND user_id = $2;`,
      [beneficiaryId, userId]
    );

    if (checkRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Beneficiary not found');
      err.statusCode = 404;
      throw err;
    }

    await this.pool.query(
      `UPDATE beneficiaries
       SET status = 'INACTIVE', updated_at = NOW()
       WHERE id = $1 AND user_id = $2;`,
      [beneficiaryId, userId]
    );

    this.logger.log(`Soft-deleted (deactivated) beneficiary ${beneficiaryId} for user ${userId}`, 'BeneficiaryService');
    return { success: true };
  }
}
