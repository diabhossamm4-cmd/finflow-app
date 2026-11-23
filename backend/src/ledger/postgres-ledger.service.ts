import pg from 'pg';
import crypto from 'node:crypto';
import { LedgerValidator, LedgerPostingValidationEntry, JournalEntryValidationInput, AccountBalanceValidationInfo } from './ledger-validator.js';

export interface CreateAccountOptions {
  code: string;
  name: string;
  type: string;
  currency: string;
  walletId?: string | null;
  allowNegative?: boolean;
}

export interface LedgerPostingInput extends LedgerPostingValidationEntry {
  accountCode: string;
  direction: 'DEBIT' | 'CREDIT' | string;
  amountCents: string | bigint | number;
  currency: string;
}

export interface JournalEntryInput extends JournalEntryValidationInput {
  transactionRef: string;
  type: string;
  description: string;
  metadata?: Record<string, any>;
  postings: LedgerPostingInput[];
}

export interface JournalEntryExecutionResult {
  isCached: boolean;
  statusCode: number;
  body: any;
}

export class PostgresLedgerService {
  public pool: pg.Pool;

  /**
   * @param pool
   */
  constructor(pool: pg.Pool) {
    this.pool = pool;
  }

  computeHash(payload: any): string {
    const serialized = JSON.stringify(payload || {}, (key, value) =>
      typeof value === 'bigint' ? value.toString() : value
    );
    return crypto.createHash('sha256').update(serialized).digest('hex');
  }

  /**
   * Creates an account in the ledger_accounts table (idempotent).
   */
  async createAccount(client: pg.PoolClient | pg.Client, options: CreateAccountOptions): Promise<any> {
    const { code, name, type, currency, walletId = null, allowNegative = false } = options;
    const query = `
      INSERT INTO ledger_accounts (id, code, name, type, currency, wallet_id, allow_negative, created_at)
      VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (code) DO UPDATE
      SET name = EXCLUDED.name,
          wallet_id = COALESCE(EXCLUDED.wallet_id, ledger_accounts.wallet_id),
          allow_negative = EXCLUDED.allow_negative
      RETURNING id, code, name, type, currency, allow_negative, created_at;
    `;
    const res = await client.query(query, [code, name, type, currency, walletId, allowNegative]);
    return res.rows[0];
  }

  /**
   * Records an atomic, balanced, double-entry journal entry with real PostgreSQL row-level locks.
   */
  async recordJournalEntry(
    dto: JournalEntryInput,
    idempotencyKey: string | null = null,
    userId: string | null = null,
    clientParam: pg.PoolClient | null = null
  ): Promise<JournalEntryExecutionResult> {
    const client: pg.PoolClient = clientParam || await this.pool.connect();
    const ownsClient = !clientParam;

    try {
      if (ownsClient) {
        await client.query('BEGIN;');
      }

      // User Row Lock (Ensures consistent global lock hierarchy across Transfer, Exchange, and Deposit)
      if (userId) {
        await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE;', [userId]);
      }

      // 1. Idempotency Gate with PostgreSQL Row Locking and Zombie Recovery
      if (idempotencyKey && userId) {
        const hash = this.computeHash(dto);
        let acquired = false;
        let record: any = null;

        while (!acquired) {
          // Attempt atomic insert with ON CONFLICT DO NOTHING
          await client.query(`
            INSERT INTO idempotency_records (user_id, key, endpoint, request_hash, status, expires_at, created_at, updated_at)
            VALUES ($1, $2, '/ledger/journal-entry', $3, 'PROCESSING', NOW() + INTERVAL '120 seconds', NOW(), NOW())
            ON CONFLICT (user_id, key) DO NOTHING;
          `, [userId, idempotencyKey, hash]);

          // Lock row with SELECT FOR UPDATE (waits if another transaction is in-flight)
          const lockRes = await client.query(`
            SELECT status, status_code, response_body, expires_at, request_hash
            FROM idempotency_records
            WHERE user_id = $1 AND key = $2
            FOR UPDATE;
          `, [userId, idempotencyKey]);

          if (lockRes.rows.length === 0) {
            // Previous in-flight transaction rolled back, retry loop
            continue;
          }

          record = lockRes.rows[0];
          acquired = true;
        }

        // Check if cached completed response exists
        if (record.status === 'COMPLETED') {
          await client.query('COMMIT;');
          return {
            isCached: true,
            statusCode: record.status_code,
            body: record.response_body
          };
        }

        // Validate payload hash match
        if (record.request_hash && record.request_hash !== hash) {
          throw new Error(`CONFLICT: Idempotency key '${idempotencyKey}' was already used with different payload`);
        }

        // Check for zombie lock
        const now = new Date();
        if (record.status === 'PROCESSING' && new Date(record.expires_at) < now) {
          await client.query(`
            UPDATE idempotency_records
            SET expires_at = NOW() + INTERVAL '120 seconds', updated_at = NOW()
            WHERE user_id = $1 AND key = $2;
          `, [userId, idempotencyKey]);
        }
      }

      // 2. Row-Level Locks (SELECT FOR UPDATE) on all involved accounts in deterministic order to prevent deadlocks
      const distinctCodes = [...new Set(dto.postings.map(p => p.accountCode))].sort();
      const accountsMap = new Map<string, any>();

      for (const code of distinctCodes) {
        const res = await client.query(`
          SELECT id, code, name, type, currency, wallet_id, allow_negative
          FROM ledger_accounts
          WHERE code = $1
          FOR UPDATE;
        `, [code]);

        if (res.rows.length === 0) {
          throw new Error(`Referenced ledger account does not exist: ${code}`);
        }
        accountsMap.set(code, res.rows[0]);
      }

      // Also lock and fetch materialized balances for customer liability accounts
      const balancesMap = new Map<string, { balanceId: string; currentBalanceCents: bigint }>();
      for (const [code, acct] of accountsMap.entries()) {
        if (acct.type === 'LIABILITY' && acct.wallet_id) {
          const balRes = await client.query(`
            SELECT id, amount_cents
            FROM wallet_balances
            WHERE wallet_id = $1 AND currency = $2
            FOR UPDATE;
          `, [acct.wallet_id, acct.currency]);

          if (balRes.rows.length > 0) {
            balancesMap.set(code, {
              balanceId: balRes.rows[0].id,
              currentBalanceCents: BigInt(balRes.rows[0].amount_cents)
            });
          }
        }
      }

      // 3. Double-Entry Invariant Validation
      const validatorAccounts = new Map<string, AccountBalanceValidationInfo>();
      for (const [code, acct] of accountsMap.entries()) {
        const balInfo = balancesMap.get(code);
        validatorAccounts.set(code, {
          currency: acct.currency,
          allowNegative: acct.allow_negative,
          currentBalanceCents: balInfo ? balInfo.currentBalanceCents : 0n
        });
      }

      LedgerValidator.validateJournalEntry(dto, validatorAccounts);

      // 4. Atomic Execution: Insert Journal Entry & Postings
      const entryId = crypto.randomUUID();
      await client.query(`
        INSERT INTO ledger_journal_entries (id, transaction_ref, type, description, timestamp, metadata)
        VALUES ($1, $2, $3, $4, NOW(), $5);
      `, [entryId, dto.transactionRef, dto.type, dto.description, JSON.stringify(dto.metadata || {})]);

      for (const p of dto.postings) {
        const acct = accountsMap.get(p.accountCode);
        const amountBig = BigInt(p.amountCents);

        // Append immutable posting
        await client.query(`
          INSERT INTO ledger_postings (id, journal_entry_id, account_id, direction, amount_cents, currency, created_at)
          VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW());
        `, [entryId, acct.id, p.direction, amountBig.toString(), p.currency]);

        // Update Materialized Balance
        const balInfo = balancesMap.get(p.accountCode);
        if (balInfo) {
          const delta = (p.direction === 'CREDIT') ? amountBig : -amountBig;
          const newBalance = balInfo.currentBalanceCents + delta;

          if (!acct.allow_negative && newBalance < 0n) {
            throw new Error(`INSUFFICIENT_FUNDS: Account ${p.accountCode} cannot go negative`);
          }

          await client.query(`
            UPDATE wallet_balances
            SET amount_cents = $1, version = version + 1, updated_at = NOW()
            WHERE id = $2;
          `, [newBalance.toString(), balInfo.balanceId]);

          balInfo.currentBalanceCents = newBalance;
        }
      }

      // 5. Update Idempotency Record
      const resultDto = {
        id: entryId,
        transactionRef: dto.transactionRef,
        type: dto.type,
        description: dto.description,
        postingsCount: dto.postings.length,
        status: 'COMPLETED'
      };

      if (idempotencyKey && userId) {
        await client.query(`
          UPDATE idempotency_records
          SET status = 'COMPLETED', status_code = 201, response_body = $1, updated_at = NOW()
          WHERE user_id = $2 AND key = $3;
        `, [JSON.stringify(resultDto), userId, idempotencyKey]);
      }

      if (ownsClient) {
        await client.query('COMMIT;');
      }
      return { isCached: false, statusCode: 201, body: resultDto };
    } catch (err) {
      if (ownsClient) {
        await client.query('ROLLBACK;');
      }
      throw err;
    } finally {
      if (ownsClient) {
        client.release();
      }
    }
  }
}
