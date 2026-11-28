import crypto from 'node:crypto';
import { DepositDto } from '../dto/deposit.dto.js';
import { WalletResponseDto, DepositResponseDto } from '../dto/wallet-response.dto.js';
import { PostgresLedgerService } from '../../ledger/postgres-ledger.service.js';
import { SYSTEM_ACCOUNTS } from '../../ledger/ledger.constants.js';

export class WalletService {
  constructor(
    private readonly pool: any,
    private readonly ledgerService: PostgresLedgerService
  ) {}

  /**
   * Retrieves the wallet and all currency balances for the authenticated user.
   */
  async getWallet(userId: string): Promise<WalletResponseDto> {
    const walletRes = await this.pool.query(
      'SELECT id, user_id, status, created_at, updated_at FROM wallets WHERE user_id = $1;',
      [userId]
    );

    if (walletRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Wallet not found for user');
      err.statusCode = 404;
      throw err;
    }

    const wallet = walletRes.rows[0];

    const balancesRes = await this.pool.query(
      'SELECT currency, amount_cents FROM wallet_balances WHERE wallet_id = $1 ORDER BY currency ASC;',
      [wallet.id]
    );

    const balances = balancesRes.rows.map((b: any) => {
      const amountBig = BigInt(b.amount_cents);
      const isNeg = amountBig < 0n;
      const abs = isNeg ? -amountBig : amountBig;
      const major = abs / 100n;
      const minor = abs % 100n;
      const formatted = `${isNeg ? '-' : ''}${major}.${minor.toString().padStart(2, '0')}`;

      return {
        currency: b.currency,
        amountCents: b.amount_cents.toString(),
        formatted
      };
    });

    return {
      walletId: wallet.id,
      userId: wallet.user_id,
      status: wallet.status,
      balances
    };
  }

  /**
   * Executes an atomic, double-entry balanced deposit into the user's wallet.
   * Enforces idempotency, row-level locking, non-negative invariants, and updates materialized balances.
   */
  async deposit(userId: string, dto: DepositDto, idempotencyKey?: string): Promise<DepositResponseDto> {
    // 1. DTO Validation
    const validation = DepositDto.validate(dto);
    if (!validation.valid) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    // 2. Idempotency Key Validation
    if (!idempotencyKey || typeof idempotencyKey !== 'string' || idempotencyKey.trim().length === 0) {
      const err: any = new Error('BAD_REQUEST: Idempotency-Key header is required for deposit operations');
      err.statusCode = 400;
      throw err;
    }

    const currency = dto.currency.toUpperCase();
    const amountBig = BigInt(String(dto.amountCents).trim());

    // 3. User Wallet Check
    const walletRes = await this.pool.query(
      'SELECT id, status FROM wallets WHERE user_id = $1;',
      [userId]
    );

    if (walletRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Wallet not found for user');
      err.statusCode = 404;
      throw err;
    }

    const wallet = walletRes.rows[0];
    if (wallet.status !== 'ACTIVE') {
      const err: any = new Error('FORBIDDEN: Wallet is not active');
      err.statusCode = 403;
      throw err;
    }

    // 4. Ensure System Settlement Account & Customer Liability Account exist in ledger_accounts
    const bankAccountCode = SYSTEM_ACCOUNTS.BANK_SETTLEMENT(currency);
    const customerAccountCode = SYSTEM_ACCOUNTS.CUSTOMER_WALLET(userId, currency);

    const client = await this.pool.connect();
    try {
      await this.ledgerService.createAccount(client, {
        code: bankAccountCode,
        name: `${currency} Central Bank Settlement`,
        type: 'ASSET',
        currency,
        allowNegative: true
      });

      await this.ledgerService.createAccount(client, {
        code: customerAccountCode,
        name: `Customer ${currency} Wallet`,
        type: 'LIABILITY',
        currency,
        walletId: wallet.id,
        allowNegative: false
      });
    } finally {
      client.release();
    }

    // 5. Build Balanced Double-Entry Journal DTO
    // DEBIT  ASSET:BANK:<currency>   <amountCents>
    // CREDIT LIABILITY:USER:<userId>:<currency> <amountCents>
    const journalDto = {
      transactionRef: `dep_${userId}_${idempotencyKey}`,
      type: 'DEPOSIT',
      description: `Wallet deposit of ${amountBig} minor units (${currency})`,
      postings: [
        { accountCode: bankAccountCode, direction: 'DEBIT', amountCents: amountBig, currency },
        { accountCode: customerAccountCode, direction: 'CREDIT', amountCents: amountBig, currency }
      ],
      metadata: {
        userId,
        walletId: wallet.id,
        currency,
        amountCents: amountBig.toString()
      }
    };

    // 6. Record Journal Entry via LedgerService (with atomic locks & idempotency)
    const ledgerResult = await this.ledgerService.recordJournalEntry(journalDto, idempotencyKey as any, userId as any);

    if (ledgerResult.isCached) {
      return {
        ...ledgerResult.body,
        isCached: true
      };
    }

    // 7. Retrieve updated materialized balance
    const balRes = await this.pool.query(
      'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
      [wallet.id, currency]
    );

    const currentBalanceCents = balRes.rows.length > 0 ? balRes.rows[0].amount_cents.toString() : amountBig.toString();

    // 8. Dispatch In-App Notification (Deduplicated via eventKey)
    const formattedDeposit = `${amountBig / 100n}.${(amountBig % 100n).toString().padStart(2, '0')}`;
    await this.pool.query(
      `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
       VALUES (
         gen_random_uuid(),
         $1,
         $2,
         'TRANSACTION',
         'Deposit Credited',
         $3,
         $4,
         false,
         NOW()
       )
       ON CONFLICT (user_id, event_key) DO NOTHING;`,
      [
        userId,
        `deposit_${journalDto.transactionRef}`,
        `Your account was credited with ${formattedDeposit} ${currency}.`,
        JSON.stringify({ transactionRef: journalDto.transactionRef, currency, amountCents: amountBig.toString() })
      ]
    ).catch(() => {});

    const responsePayload: DepositResponseDto = {
      success: true,
      transactionRef: journalDto.transactionRef,
      currency,
      depositedAmountCents: amountBig.toString(),
      currentBalanceCents,
      walletId: wallet.id,
      status: 'COMPLETED',
      isCached: false
    };

    return responsePayload;
  }

  /**
   * Consistency Audit Helper:
   * Computes the balance implied by the double-entry customer ledger postings.
   * For customer liability account: Balance = SUM(CREDIT) - SUM(DEBIT).
   */
  async getLedgerBalance(userId: string, currency: string): Promise<bigint> {
    const customerAccountCode = SYSTEM_ACCOUNTS.CUSTOMER_WALLET(userId, currency);
    const res = await this.pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN p.direction = 'CREDIT' THEN p.amount_cents ELSE -p.amount_cents END), 0) as ledger_balance
      FROM ledger_postings p
      JOIN ledger_accounts a ON p.account_id = a.id
      WHERE a.code = $1;
    `, [customerAccountCode]);

    return BigInt(res.rows[0].ledger_balance);
  }
}
