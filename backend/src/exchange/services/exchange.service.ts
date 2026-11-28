import crypto from 'node:crypto';
import { ExchangeQuoteDto } from '../dto/exchange-quote.dto.js';
import { ExecuteExchangeDto } from '../dto/execute-exchange.dto.js';
import { ExchangeQuoteResponseDto, ExecuteExchangeResponseDto } from '../dto/exchange-response.dto.js';
import { DeterministicFxCalculator } from './deterministic-fx-calculator.js';
import { FxRateProvider } from './fx-rate-provider.interface.js';
import { PostgresLedgerService } from '../../ledger/postgres-ledger.service.js';
import { SYSTEM_ACCOUNTS } from '../../ledger/ledger.constants.js';
import { KycLimitService } from '../../kyc/services/kyc-limit.service.js';

export class ExchangeService {
  constructor(
    private readonly pool: any,
    private readonly fxRateProvider: FxRateProvider,
    private readonly ledgerService: PostgresLedgerService,
    private readonly kycLimitService: KycLimitService = new KycLimitService(pool)
  ) {}

  /**
   * Retrieves current mid-market cross rates.
   */
  async getRates(): Promise<Record<string, string>> {
    return this.fxRateProvider.getRates();
  }

  /**
   * Ensures system clearing and fee revenue accounts exist.
   */
  async ensureAccountsExist(fromCurr: string, toCurr: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await this.ledgerService.createAccount(client, {
        code: SYSTEM_ACCOUNTS.FX_CLEARING(fromCurr),
        name: `FX Clearing ${fromCurr}`,
        type: 'CLEARING',
        currency: fromCurr,
        allowNegative: true
      });

      await this.ledgerService.createAccount(client, {
        code: SYSTEM_ACCOUNTS.FX_CLEARING(toCurr),
        name: `FX Clearing ${toCurr}`,
        type: 'CLEARING',
        currency: toCurr,
        allowNegative: true
      });

      await this.ledgerService.createAccount(client, {
        code: SYSTEM_ACCOUNTS.FEE_REVENUE(fromCurr),
        name: `Fee Revenue ${fromCurr}`,
        type: 'REVENUE',
        currency: fromCurr,
        allowNegative: false
      });
    } finally {
      client.release();
    }
  }

  /**
   * Creates a deterministic exchange quote with server-side 60s TTL.
   */
  async createQuote(userId: string, dto: ExchangeQuoteDto): Promise<ExchangeQuoteResponseDto> {
    const validation = ExchangeQuoteDto.validate(dto);
    if (!validation.valid || !validation.parsed) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const { fromCurrency, toCurrency, sourceAmountCents } = validation.parsed;

    // Ensure system clearing accounts exist
    await this.ensureAccountsExist(fromCurrency, toCurrency);

    // Fetch deterministic rate from provider
    const rateStr = await this.fxRateProvider.getRate(fromCurrency, toCurrency);

    // Compute quote deterministically using BigInt fixed precision
    const computed = DeterministicFxCalculator.computeQuote(sourceAmountCents, rateStr);
    const expiresAt = new Date(Date.now() + 60 * 1000); // 60 seconds TTL
    const quoteId = crypto.randomUUID();

    await this.pool.query(`
      INSERT INTO exchange_quotes (
        id, user_id, from_currency, to_currency, source_amount_cents,
        exchange_rate, fee_cents, target_amount_cents, expires_at, used, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, NOW());
    `, [
      quoteId,
      userId,
      fromCurrency,
      toCurrency,
      computed.sourceAmountCents.toString(),
      computed.rate,
      computed.feeCents.toString(),
      computed.targetAmountCents.toString(),
      expiresAt
    ]);

    return {
      quoteId,
      fromCurrency,
      toCurrency,
      sourceAmountCents: computed.sourceAmountCents.toString(),
      rate: computed.rate,
      feeCents: computed.feeCents.toString(),
      netSourceCents: computed.netSourceCents.toString(),
      targetAmountCents: computed.targetAmountCents.toString(),
      expiresAt: expiresAt.toISOString(),
      status: 'ACTIVE',

      // Backward compatibility aliases
      quote_id: quoteId,
      from_currency: fromCurrency,
      to_currency: toCurrency,
      source_amount_cents: Number(computed.sourceAmountCents),
      fee_cents: Number(computed.feeCents),
      target_amount_cents: Number(computed.targetAmountCents),
      expires_at: expiresAt.getTime()
    };
  }

  /**
   * Executes atomic currency conversion against a valid, unexpired, unconsumed quote.
   */
  async executeExchange(userId: string, dto: ExecuteExchangeDto, idempotencyKey?: string): Promise<ExecuteExchangeResponseDto> {
    const validation = ExecuteExchangeDto.validate(dto);
    if (!validation.valid || !validation.parsed) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const { quoteId } = validation.parsed;
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN;');

      // User Row Lock (Prevents FK share-lock deadlocks and ensures atomic transaction limit serialization)
      await client.query(
        `SELECT id, kyc_status FROM users WHERE id = $1 FOR UPDATE;`,
        [userId]
      );

      // 1. Idempotency Gate (if key provided)
      if (idempotencyKey) {
        const hash = crypto.createHash('sha256').update(JSON.stringify({ userId, quoteId })).digest('hex');

        await client.query(`
          INSERT INTO idempotency_records (user_id, key, endpoint, request_hash, status, expires_at, created_at, updated_at)
          VALUES ($1, $2, '/api/exchange', $3, 'PROCESSING', NOW() + INTERVAL '120 seconds', NOW(), NOW())
          ON CONFLICT (user_id, key) DO NOTHING;
        `, [userId, idempotencyKey, hash]);

        const lockRes = await client.query(`
          SELECT status, status_code, response_body, expires_at
          FROM idempotency_records
          WHERE user_id = $1 AND key = $2
          FOR UPDATE;
        `, [userId, idempotencyKey]);

        const record = lockRes.rows[0];
        if (record && record.status === 'COMPLETED') {
          await client.query('COMMIT;');
          return {
            ...record.response_body,
            isCached: true
          };
        }
      }

      // 2. Lock and Validate the Exchange Quote
      const quoteRes = await client.query(`
        SELECT id, user_id, from_currency, to_currency, source_amount_cents,
               exchange_rate, fee_cents, target_amount_cents, expires_at, used
        FROM exchange_quotes
        WHERE id = $1
        FOR UPDATE;
      `, [quoteId]);

      if (quoteRes.rows.length === 0) {
        const err: any = new Error('NOT_FOUND: Exchange quote not found');
        err.statusCode = 404;
        throw err;
      }

      const quote = quoteRes.rows[0];

      // Replay Protection
      if (quote.used) {
        const err: any = new Error('CONFLICT: Exchange quote has already been executed');
        err.statusCode = 409;
        throw err;
      }

      // Ownership check
      if (quote.user_id !== userId) {
        const err: any = new Error('FORBIDDEN: You do not own this exchange quote');
        err.statusCode = 403;
        throw err;
      }

      // Expiration check
      if (new Date(quote.expires_at) < new Date()) {
        const err: any = new Error('BAD_REQUEST: Exchange quote has expired');
        err.statusCode = 400;
        throw err;
      }

      // Ensure system accounts exist in committed state
      await this.ensureAccountsExist(quote.from_currency, quote.to_currency);

      // 3. Lock user wallet and check active status
      const walletRes = await client.query(`
        SELECT id, status FROM wallets WHERE user_id = $1 FOR UPDATE;
      `, [userId]);

      if (walletRes.rows.length === 0 || walletRes.rows[0].status !== 'ACTIVE') {
        const err: any = new Error('FORBIDDEN: User wallet is not active');
        err.statusCode = 403;
        throw err;
      }
      const walletId = walletRes.rows[0].id;

      const fromCurr = quote.from_currency;
      const toCurr = quote.to_currency;
      const sourceAmountBig = BigInt(quote.source_amount_cents);
      const feeBig = BigInt(quote.fee_cents);
      const targetAmountBig = BigInt(quote.target_amount_cents);
      const netSourceBig = sourceAmountBig - feeBig;

      // Check source balance
      const sourceBalRes = await client.query(`
        SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2 FOR UPDATE;
      `, [walletId, fromCurr]);

      if (sourceBalRes.rows.length === 0 || BigInt(sourceBalRes.rows[0].amount_cents) < sourceAmountBig) {
        const err: any = new Error(`INSUFFICIENT_FUNDS: Insufficient ${fromCurr} balance for exchange`);
        err.statusCode = 400;
        throw err;
      }

      // KYC & Transaction Limits Verification (Server-Side Enforced within Atomic Transaction)
      await this.kycLimitService.checkAndEnforceLimit(client, userId, sourceAmountBig, fromCurr);

      // 4. Build Multi-Currency Balanced Double-Entry Journal Entry
      const userSourceAccount = SYSTEM_ACCOUNTS.CUSTOMER_WALLET(userId, fromCurr);
      const userTargetAccount = SYSTEM_ACCOUNTS.CUSTOMER_WALLET(userId, toCurr);
      const fxClearingSource = SYSTEM_ACCOUNTS.FX_CLEARING(fromCurr);
      const fxClearingTarget = SYSTEM_ACCOUNTS.FX_CLEARING(toCurr);
      const feeRevenueAccount = SYSTEM_ACCOUNTS.FEE_REVENUE(fromCurr);

      const journalDto = {
        transactionRef: `ex_${userId}_${quoteId}`,
        type: 'EXCHANGE',
        description: `Currency conversion: ${sourceAmountBig} ${fromCurr} to ${targetAmountBig} ${toCurr} (Rate: ${quote.exchange_rate})`,
        postings: [
          // Leg 1: Source Currency Balanced Postings
          { accountCode: userSourceAccount, direction: 'DEBIT', amountCents: sourceAmountBig, currency: fromCurr },
          { accountCode: fxClearingSource, direction: 'CREDIT', amountCents: netSourceBig, currency: fromCurr },
          { accountCode: feeRevenueAccount, direction: 'CREDIT', amountCents: feeBig, currency: fromCurr },
          // Leg 2: Target Currency Balanced Postings
          { accountCode: fxClearingTarget, direction: 'DEBIT', amountCents: targetAmountBig, currency: toCurr },
          { accountCode: userTargetAccount, direction: 'CREDIT', amountCents: targetAmountBig, currency: toCurr }
        ],
        metadata: {
          quoteId,
          userId,
          walletId,
          exchangeRate: quote.exchange_rate.toString(),
          feeCents: feeBig.toString()
        }
      };

      // 5. Execute Postings & Materialized Balance Updates Atomically on the same client
      await (this.ledgerService as any).recordJournalEntry(journalDto, null, null, client);

      // 6. Mark Quote Used
      await client.query('UPDATE exchange_quotes SET used = true WHERE id = $1;', [quoteId]);

      // 7. Fetch Updated Balances
      const updatedBals = await client.query(`
        SELECT currency, amount_cents FROM wallet_balances WHERE wallet_id = $1 ORDER BY currency ASC;
      `, [walletId]);

      const balances = updatedBals.rows.map((b: any) => ({
        currency: b.currency,
        amountCents: b.amount_cents.toString()
      }));

      const responsePayload: ExecuteExchangeResponseDto = {
        success: true,
        exchangeId: journalDto.transactionRef,
        quoteId,
        fromCurrency: fromCurr,
        toCurrency: toCurr,
        debitedCents: sourceAmountBig.toString(),
        creditedCents: targetAmountBig.toString(),
        feeCents: feeBig.toString(),
        rate: quote.exchange_rate.toString(),
        status: 'COMPLETED',
        timestamp: new Date().toISOString(),
        balances,
        isCached: false,

        // Backward compatibility aliases
        exchange_id: journalDto.transactionRef,
        from_currency: fromCurr,
        to_currency: toCurr,
        debited_cents: Number(sourceAmountBig),
        credited_cents: Number(targetAmountBig),
        fee_cents: Number(feeBig)
      };

      // Store in idempotency records if key provided
      if (idempotencyKey) {
        await client.query(`
          UPDATE idempotency_records
          SET status = 'COMPLETED', status_code = 200, response_body = $1, updated_at = NOW()
          WHERE user_id = $2 AND key = $3;
        `, [JSON.stringify(responsePayload), userId, idempotencyKey]);
      }

      await client.query('COMMIT;');

      // Post-Commit In-App Notification for Currency Exchange
      const fmtSrc = `${sourceAmountBig / 100n}.${(sourceAmountBig % 100n).toString().padStart(2, '0')}`;
      const fmtTgt = `${targetAmountBig / 100n}.${(targetAmountBig % 100n).toString().padStart(2, '0')}`;
      this.pool.query(`
        INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
        VALUES (
          gen_random_uuid(),
          $1,
          $2,
          'TRANSACTION',
          'Currency Exchange Completed',
          $3,
          $4,
          false,
          NOW()
        )
        ON CONFLICT (user_id, event_key) DO NOTHING;
      `, [
        userId,
        `exchange_${quoteId}`,
        `Converted ${fmtSrc} ${fromCurr} to ${fmtTgt} ${toCurr} at rate ${quote.exchange_rate}.`,
        JSON.stringify({ quoteId, fromCurrency: fromCurr, toCurrency: toCurr, sourceAmountCents: sourceAmountBig.toString(), targetAmountCents: targetAmountBig.toString() })
      ]).catch(() => {});

      return responsePayload;
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }
}
