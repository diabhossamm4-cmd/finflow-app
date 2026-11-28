import crypto from 'node:crypto';
import { CreateTransferDto, calculateTransferFee } from '../dto/create-transfer.dto.js';
import { TransferResponseDto } from '../dto/transfer-response.dto.js';
import { PostgresLedgerService } from '../../ledger/postgres-ledger.service.js';
import { PasswordService } from '../../auth/services/password.service.js';
import { SYSTEM_ACCOUNTS } from '../../ledger/ledger.constants.js';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';
import { KycLimitService } from '../../kyc/services/kyc-limit.service.js';

/**
 * Transfer Processing Architecture:
 * In this milestone, internal transfers and external clearing transfers execute
 * synchronously and atomically within a single PostgreSQL database transaction
 * (PENDING -> COMPLETED).
 * 
 * The PROCESSING state is defined in the TransferStatus enum for forward compatibility
 * with future multi-step asynchronous settlement workflows (e.g. ACH / SEPA multi-day clearing,
 * SWIFT network confirmation, or asynchronous payment processor webhooks).
 * Synchronous transfers in this milestone commit directly to COMPLETED upon transaction commit.
 *
 * Valid Transfer State Machine transitions:
 * - PENDING -> COMPLETED (synchronous atomic execution in single transaction)
 * - PENDING -> FAILED (rejection or insufficient funds)
 * - PENDING -> CANCELLED (pre-execution cancellation)
 * - PROCESSING -> COMPLETED / FAILED / CANCELLED (reserved for future multi-step async clearing)
 * - COMPLETED -> [] (Terminal in this milestone. Full financial reversals require compensating
 *                     double-entry ledger postings, balance updates, dual authorization, and
 *                     are reserved for a dedicated future reversal milestone. Direct status mutation
 *                     to REVERSED is strictly blocked to prevent unbacked balance discrepancies).
 */
export const VALID_TRANSFER_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['COMPLETED', 'FAILED', 'CANCELLED'],
  PROCESSING: ['COMPLETED', 'FAILED', 'CANCELLED'],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
  REVERSED: []
};

/**
 * Enterprise Transfer Service
 * Enforces atomic double-entry postings, deterministic lock ordering, double-spend prevention,
 * strict PIN verification, and idempotency key fingerprinting.
 */
export class TransferService {
  constructor(
    private readonly pool: any,
    private readonly ledgerService: PostgresLedgerService,
    private readonly passwordService: PasswordService,
    private readonly logger: StructuredLogger = new StructuredLogger(),
    private readonly kycLimitService: KycLimitService = new KycLimitService(pool)
  ) {
    this.logger.setContext('TransferService');
  }

  /**
   * Validates state machine transition
   */
  validateStateTransition(currentStatus: string, targetStatus: string): void {
    const allowed = VALID_TRANSFER_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(targetStatus)) {
      const err: any = new Error(`INVALID_STATE_TRANSITION: Cannot transition transfer from '${currentStatus}' to '${targetStatus}'`);
      err.statusCode = 400;
      throw err;
    }
  }

  /**
   * Ensures system clearing and fee accounts exist in ledger_accounts
   */
  async ensureAccountsExist(currency: string, senderUserId: string, senderWalletId: string, receiverUserId?: string, receiverWalletId?: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      // 1. Fee Revenue Account
      await this.ledgerService.createAccount(client, {
        code: SYSTEM_ACCOUNTS.FEE_REVENUE(currency),
        name: `Transfer Fee Revenue ${currency}`,
        type: 'REVENUE',
        currency,
        allowNegative: false
      });

      // 2. Transfer Clearing Account (for outbound/external settlements)
      await this.ledgerService.createAccount(client, {
        code: SYSTEM_ACCOUNTS.TRANSFER_CLEARING(currency),
        name: `Transfer Clearing ${currency}`,
        type: 'CLEARING',
        currency,
        allowNegative: true
      });

      // 3. Sender Wallet Account
      await this.ledgerService.createAccount(client, {
        code: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(senderUserId, currency),
        name: `Customer Wallet ${currency}`,
        type: 'LIABILITY',
        currency,
        walletId: senderWalletId as any,
        allowNegative: false
      });

      // 4. Receiver Wallet Account (if internal transfer)
      if (receiverUserId && receiverWalletId) {
        await this.ledgerService.createAccount(client, {
          code: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(receiverUserId, currency),
          name: `Customer Wallet ${currency}`,
          type: 'LIABILITY',
          currency,
          walletId: receiverWalletId as any,
          allowNegative: false
        });
      }
    } finally {
      client.release();
    }
  }

  /**
   * Executes atomic money transfer with strict row-level locking, double-spend protection,
   * PIN verification, and idempotency guarantees.
   */
  async executeTransfer(senderUserId: string, body: any, idempotencyKey?: string): Promise<{ success: boolean; transfer: TransferResponseDto; balances: any[] }> {
    if (!senderUserId || typeof senderUserId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    // 1. Idempotency Key Check
    if (!idempotencyKey || typeof idempotencyKey !== 'string' || idempotencyKey.trim().length === 0) {
      const err: any = new Error('BAD_REQUEST: Idempotency-Key header is required for transfers');
      err.statusCode = 400;
      throw err;
    }
    const cleanIdempotencyKey = idempotencyKey.trim();

    // 2. DTO Validation
    const validation = CreateTransferDto.validate(body);
    if (!validation.valid || !validation.parsed) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const { beneficiaryId, currency, amountCents, pin, reference } = validation.parsed;

    // 3. Request Fingerprint (SHA-256 of normalized financial payload - excluding PIN)
    const requestHash = crypto.createHash('sha256').update(JSON.stringify({
      beneficiaryId,
      currency,
      amountCents: String(amountCents),
      reference
    })).digest('hex');

    // 4. Check Idempotency Record (Fast path for completed / in-flight requests)
    const existingIdemRes = await this.pool.query(
      `SELECT status, status_code, response_body, request_hash, expires_at
       FROM idempotency_records
       WHERE user_id = $1 AND key = $2;`,
      [senderUserId, cleanIdempotencyKey]
    );

    if (existingIdemRes.rows.length > 0) {
      const existing = existingIdemRes.rows[0];

      // Key reuse check with different payload
      if (existing.request_hash && existing.request_hash !== requestHash) {
        const err: any = new Error('CONFLICT: Idempotency key was already used with a different request payload');
        err.statusCode = 409;
        throw err;
      }

      if (existing.status === 'COMPLETED') {
        this.logger.log(`Idempotency cache hit for key ${cleanIdempotencyKey} (User: ${senderUserId})`, 'TransferService');
        return existing.response_body;
      }

      if (existing.status === 'PROCESSING') {
        const isExpired = new Date(existing.expires_at) < new Date();
        if (!isExpired) {
          const err: any = new Error('CONFLICT: Transfer request with this idempotency key is already in flight');
          err.statusCode = 409;
          throw err;
        }
        this.logger.warn(`Recovered from zombie idempotency lock for key ${cleanIdempotencyKey}`, 'TransferService');
      }
    }

    // 5. Verify User Security PIN (Argon2id)
    const senderRes = await this.pool.query(
      `SELECT id, pin_hash, pin_salt FROM users WHERE id = $1;`,
      [senderUserId]
    );

    if (senderRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: User not found');
      err.statusCode = 404;
      throw err;
    }

    const senderUser = senderRes.rows[0];
    const isPinValid = await this.passwordService.verifyPin(senderUser.pin_hash, pin);
    if (!isPinValid) {
      const err: any = new Error('UNAUTHORIZED: Invalid security PIN');
      err.statusCode = 401;
      throw err;
    }

    // 6. Beneficiary Validation & Ownership Verification
    const benRes = await this.pool.query(
      `SELECT * FROM beneficiaries WHERE id = $1 AND user_id = $2;`,
      [beneficiaryId, senderUserId]
    );

    if (benRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Beneficiary not found');
      err.statusCode = 404;
      throw err;
    }

    const beneficiary = benRes.rows[0];
    if (beneficiary.status !== 'ACTIVE') {
      const err: any = new Error('BAD_REQUEST: Beneficiary is inactive');
      err.statusCode = 400;
      throw err;
    }

    if (beneficiary.currency !== currency) {
      const err: any = new Error(`BAD_REQUEST: Transfer currency '${currency}' must match beneficiary currency '${beneficiary.currency}'`);
      err.statusCode = 400;
      throw err;
    }

    // 7. Resolve Destination Account (Internal vs External Bank)
    let isInternal = beneficiary.type === 'INTERNAL';
    let receiverUserId: string | null = null;
    let receiverWalletId: string | null = null;

    if (isInternal) {
      const receiverRes = await this.pool.query(
        `SELECT id, email FROM users WHERE id::text = $1 OR email = $1;`,
        [beneficiary.account_identifier]
      );

      if (receiverRes.rows.length === 0) {
        const err: any = new Error('NOT_FOUND: Internal beneficiary account not found');
        err.statusCode = 404;
        throw err;
      }

      const receiver = receiverRes.rows[0];
      receiverUserId = receiver.id;

      // Self-transfer guard
      if (receiverUserId === senderUserId) {
        const err: any = new Error('VALIDATION_ERROR: Cannot transfer money to yourself');
        err.statusCode = 400;
        throw err;
      }

      const receiverWalletRes = await this.pool.query(
        `SELECT id, status FROM wallets WHERE user_id = $1;`,
        [receiverUserId]
      );

      if (receiverWalletRes.rows.length === 0 || receiverWalletRes.rows[0].status !== 'ACTIVE') {
        const err: any = new Error('FORBIDDEN: Receiver wallet is inactive');
        err.statusCode = 403;
        throw err;
      }
      receiverWalletId = receiverWalletRes.rows[0].id;
    }

    // 8. Sender Wallet Check
    const senderWalletRes = await this.pool.query(
      `SELECT id, status FROM wallets WHERE user_id = $1;`,
      [senderUserId]
    );

    if (senderWalletRes.rows.length === 0 || senderWalletRes.rows[0].status !== 'ACTIVE') {
      const err: any = new Error('FORBIDDEN: Sender wallet is not active');
      err.statusCode = 403;
      throw err;
    }
    const senderWalletId = senderWalletRes.rows[0].id;

    // 9. Fee Calculation
    const feeCents = calculateTransferFee(amountCents);
    const totalDebitCents = amountCents + feeCents;

    // 10. Ensure System and User Ledger Accounts Exist
    await this.ensureAccountsExist(currency, senderUserId, senderWalletId, receiverUserId || undefined, receiverWalletId || undefined);

    // 11. ATOMIC TRANSACTION EXECUTION
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      // 11a. User Row Lock (Prevents FK share-lock deadlocks and ensures atomic transaction limit serialization)
      await client.query(
        `SELECT id, kyc_status FROM users WHERE id = $1 FOR UPDATE;`,
        [senderUserId]
      );

      // 11b. Atomic Idempotency Row Lock with SELECT ... FOR UPDATE
      await client.query(
        `INSERT INTO idempotency_records (key, user_id, endpoint, request_hash, status, expires_at, created_at, updated_at)
         VALUES ($1, $2, '/api/transfers', $3, 'PROCESSING', NOW() + INTERVAL '120 seconds', NOW(), NOW())
         ON CONFLICT (user_id, key) DO UPDATE
         SET expires_at = CASE WHEN idempotency_records.status = 'PROCESSING' AND idempotency_records.expires_at < NOW() THEN NOW() + INTERVAL '120 seconds' ELSE idempotency_records.expires_at END;`,
        [cleanIdempotencyKey, senderUserId, requestHash]
      );

      const idemLockRes = await client.query(
        `SELECT status, status_code, response_body, request_hash, expires_at
         FROM idempotency_records
         WHERE user_id = $1 AND key = $2
         FOR UPDATE;`,
        [senderUserId, cleanIdempotencyKey]
      );

      if (idemLockRes.rows.length > 0) {
        const idemRow = idemLockRes.rows[0];

        // Fingerprint check
        if (idemRow.request_hash && idemRow.request_hash !== requestHash) {
          const conflictErr: any = new Error('CONFLICT: Idempotency key was already used with a different request payload');
          conflictErr.statusCode = 409;
          throw conflictErr;
        }

        // If another concurrent request just completed while we waited on the lock
        if (idemRow.status === 'COMPLETED' && idemRow.response_body) {
          await client.query('ROLLBACK;');
          this.logger.log(`Idempotency cache hit after row lock for key ${cleanIdempotencyKey}`, 'TransferService');
          return typeof idemRow.response_body === 'string' ? JSON.parse(idemRow.response_body) : idemRow.response_body;
        }
      }

      // 11b. DETERMINISTIC ROW LOCKING (Wallet Balances)
      // Lock wallets in strict alphabetical order to completely prevent deadlocks:
      // min(walletId) -> max(walletId)
      let senderBalanceRow: any = null;
      let receiverBalanceRow: any = null;

      if (isInternal && receiverWalletId) {
        const sortedWalletIds = [senderWalletId, receiverWalletId].sort();
        const lockRes = await client.query(
          `SELECT id, wallet_id, currency, amount_cents
           FROM wallet_balances
           WHERE wallet_id = ANY($1::uuid[]) AND currency = $2
           ORDER BY wallet_id ASC
           FOR UPDATE;`,
          [sortedWalletIds, currency]
        );

        for (const row of lockRes.rows) {
          if (row.wallet_id === senderWalletId) senderBalanceRow = row;
          if (row.wallet_id === receiverWalletId) receiverBalanceRow = row;
        }
      } else {
        const lockRes = await client.query(
          `SELECT id, wallet_id, currency, amount_cents
           FROM wallet_balances
           WHERE wallet_id = $1 AND currency = $2
           FOR UPDATE;`,
          [senderWalletId, currency]
        );
        senderBalanceRow = lockRes.rows[0] || null;
      }

      if (!senderBalanceRow) {
        const err: any = new Error(`NOT_FOUND: Sender wallet balance for currency ${currency} not found`);
        err.statusCode = 404;
        throw err;
      }

      // 11c. Sufficient Funds Verification
      const senderCurrentBalance = BigInt(senderBalanceRow.amount_cents);
      if (senderCurrentBalance < totalDebitCents) {
        const err: any = new Error('INSUFFICIENT_FUNDS');
        err.statusCode = 422;
        throw err;
      }

      // 11d. KYC & Transaction Limits Verification (Server-Side Enforced within Atomic Transaction)
      await this.kycLimitService.checkAndEnforceLimit(client, senderUserId, amountCents, currency);

      // 11f. Record Double-Entry Ledger Postings
      const transferId = crypto.randomUUID();
      const postings: any[] = [];

      // Leg 1: Debit Sender for (amount + fee)
      postings.push({
        accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(senderUserId, currency),
        direction: 'DEBIT',
        amountCents: totalDebitCents,
        currency
      });

      if (isInternal && receiverUserId) {
        // Leg 2a: Credit Receiver for amount
        postings.push({
          accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(receiverUserId, currency),
          direction: 'CREDIT',
          amountCents: amountCents,
          currency
        });
      } else {
        // Leg 2b: Credit Outbound Transfer Clearing for amount
        postings.push({
          accountCode: SYSTEM_ACCOUNTS.TRANSFER_CLEARING(currency),
          direction: 'CREDIT',
          amountCents: amountCents,
          currency
        });
      }

      // Leg 3: Credit Platform Fee Revenue for fee
      postings.push({
        accountCode: SYSTEM_ACCOUNTS.FEE_REVENUE(currency),
        direction: 'CREDIT',
        amountCents: feeCents,
        currency
      });

      await this.ledgerService.recordJournalEntry({
        transactionRef: transferId,
        type: 'TRANSFER',
        description: `Transfer to ${beneficiary.name} (${beneficiary.account_identifier})`,
        postings
      }, null, null, client);

      // 11g. Create Transfer Record in transfers table
      const transferRes = await client.query(
        `INSERT INTO transfers (
           id, user_id, beneficiary_id, source_currency, target_currency,
           source_amount_cents, fee_cents, target_amount_cents, exchange_rate,
           status, reference, idempotency_key, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, 1.0, 'COMPLETED', $9, $10, NOW(), NOW()
         ) RETURNING *;`,
        [
          transferId,
          senderUserId,
          beneficiaryId,
          currency,
          currency,
          amountCents.toString(),
          feeCents.toString(),
          amountCents.toString(),
          reference,
          cleanIdempotencyKey
        ]
      );

      const createdTransfer = transferRes.rows[0];

      // 11h. Retrieve Sender's Updated Balances across all currencies
      const balancesRes = await client.query(
        `SELECT currency, amount_cents FROM wallet_balances WHERE wallet_id = $1 ORDER BY currency ASC;`,
        [senderWalletId]
      );

      const balances = balancesRes.rows.map((b: any) => ({
        currency: b.currency,
        amount_cents: Number(b.amount_cents),
        amountCents: String(b.amount_cents)
      }));

      const transferDto = TransferResponseDto.fromEntity(createdTransfer, beneficiary.name);
      const responsePayload = {
        success: true,
        transfer: transferDto,
        balances
      };

      // 11i. Mark Idempotency Record as COMPLETED
      await client.query(
        `UPDATE idempotency_records
         SET status = 'COMPLETED', status_code = 201, response_body = $1, updated_at = NOW()
         WHERE user_id = $2 AND key = $3;`,
        [JSON.stringify(responsePayload), senderUserId, cleanIdempotencyKey]
      );

      await client.query('COMMIT;');

      // 11j. Post-Commit In-App Notifications (Outbound and Inbound)
      const formattedAmount = `${amountCents / 100n}.${(amountCents % 100n).toString().padStart(2, '0')}`;
      this.pool.query(
        `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'TRANSACTION', 'Transfer Sent', $3, $4, false, NOW())
         ON CONFLICT (user_id, event_key) DO NOTHING;`,
        [
          senderUserId,
          `transfer_out_${transferId}`,
          `Sent ${formattedAmount} ${currency} to ${beneficiary.name}.`,
          JSON.stringify({ transferId, currency, amountCents: amountCents.toString(), beneficiaryName: beneficiary.name })
        ]
      ).catch(() => {});

      if (isInternal && receiverUserId) {
        this.pool.query(
          `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
           VALUES (gen_random_uuid(), $1, $2, 'TRANSACTION', 'Money Received', $3, $4, false, NOW())
           ON CONFLICT (user_id, event_key) DO NOTHING;`,
          [
            receiverUserId,
            `transfer_in_${transferId}`,
            `Received ${formattedAmount} ${currency} from FinFlow transfer.`,
            JSON.stringify({ transferId, currency, amountCents: amountCents.toString(), senderUserId })
          ]
        ).catch(() => {});
      }

      this.logger.log(
        `Transfer ${transferId} executed successfully: ${amountCents} ${currency} (+ ${feeCents} fee) from ${senderUserId} to ${beneficiary.name}`,
        'TransferService'
      );

      return responsePayload;
    } catch (err: any) {
      await client.query('ROLLBACK;');

      // If unique constraint was hit because concurrent request just committed
      if (err.code === '23505') {
        const winnerRes = await this.pool.query(
          `SELECT response_body FROM idempotency_records WHERE user_id = $1 AND key = $2 AND status = 'COMPLETED';`,
          [senderUserId, cleanIdempotencyKey]
        );
        if (winnerRes.rows.length > 0 && winnerRes.rows[0].response_body) {
          const body = winnerRes.rows[0].response_body;
          return typeof body === 'string' ? JSON.parse(body) : body;
        }
      }

      // Clean up in-flight idempotency record on error so future valid retries are possible
      try {
        await this.pool.query(
          `DELETE FROM idempotency_records WHERE user_id = $1 AND key = $2 AND status = 'PROCESSING';`,
          [senderUserId, cleanIdempotencyKey]
        );
      } catch {
        // Ignore secondary idempotency cleanup errors
      }

      // Record Transfer Failed notification for sender on business validation / limit failures
      if (err.statusCode === 422 || err.message?.includes('INSUFFICIENT_FUNDS') || err.message?.includes('LIMIT_EXCEEDED')) {
        const formattedAmount = `${amountCents / 100n}.${(amountCents % 100n).toString().padStart(2, '0')}`;
        const failureReason = err.message === 'INSUFFICIENT_FUNDS'
          ? 'Insufficient balance to complete the transfer'
          : (err.message || 'Transaction limit exceeded');
        this.pool.query(
          `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
           VALUES (gen_random_uuid(), $1, $2, 'TRANSACTION', 'Transfer Failed', $3, $4, false, NOW())
           ON CONFLICT (user_id, event_key) DO NOTHING;`,
          [
            senderUserId,
            `transfer_failed_${cleanIdempotencyKey}`,
            `Transfer of ${formattedAmount} ${currency} to ${beneficiary.name} failed: ${failureReason}.`,
            JSON.stringify({ currency, amountCents: amountCents.toString(), beneficiaryName: beneficiary.name, reason: failureReason })
          ]
        ).catch(() => {});
      }

      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Retrieves transfer history for the authenticated user with pagination.
   */
  async listTransfers(userId: string, limit: number = 50, offset: number = 0): Promise<{ transfers: TransferResponseDto[] }> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const safeLimit = Math.min(Math.max(1, limit), 100);
    const safeOffset = Math.max(0, offset);

    const res = await this.pool.query(
      `SELECT t.*, b.name as beneficiary_name
       FROM transfers t
       LEFT JOIN beneficiaries b ON t.beneficiary_id = b.id
       WHERE t.user_id = $1
       ORDER BY t.created_at DESC
       LIMIT $2 OFFSET $3;`,
      [userId, safeLimit, safeOffset]
    );

    const transfers = res.rows.map((row: any) =>
      TransferResponseDto.fromEntity(row, row.beneficiary_name || 'Beneficiary')
    );

    return { transfers };
  }

  /**
   * Retrieves a single transfer by ID, strictly enforcing user ownership.
   */
  async getTransferById(userId: string, transferId: string): Promise<{ transfer: TransferResponseDto }> {
    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    if (!transferId || typeof transferId !== 'string') {
      const err: any = new Error('VALIDATION_ERROR: transferId is required');
      err.statusCode = 400;
      throw err;
    }

    const res = await this.pool.query(
      `SELECT t.*, b.name as beneficiary_name
       FROM transfers t
       LEFT JOIN beneficiaries b ON t.beneficiary_id = b.id
       WHERE t.id = $1 AND t.user_id = $2;`,
      [transferId, userId]
    );

    if (res.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Transfer not found');
      err.statusCode = 404;
      throw err;
    }

    const row = res.rows[0];
    return { transfer: TransferResponseDto.fromEntity(row, row.beneficiary_name || 'Beneficiary') };
  }

  /**
   * Updates transfer status according to strict state machine rules.
   */
  async updateTransferStatus(userId: string, transferId: string, targetStatus: string): Promise<{ transfer: TransferResponseDto }> {
    const checkRes = await this.pool.query(
      `SELECT * FROM transfers WHERE id = $1 AND user_id = $2;`,
      [transferId, userId]
    );

    if (checkRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Transfer not found');
      err.statusCode = 404;
      throw err;
    }

    const currentTransfer = checkRes.rows[0];
    this.validateStateTransition(currentTransfer.status, targetStatus);

    const updateRes = await this.pool.query(
      `UPDATE transfers
       SET status = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING *;`,
      [targetStatus, transferId, userId]
    );

    return { transfer: TransferResponseDto.fromEntity(updateRes.rows[0]) };
  }
}
