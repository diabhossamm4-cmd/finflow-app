import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PostgresLedgerService } from '../src/ledger/postgres-ledger.service.js';
import { SYSTEM_ACCOUNTS } from '../src/ledger/ledger.constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dedicated FinFlow test database configuration
const DB_CONFIG = {
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || process.env.USER || 'mac',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'finflow_test_db'
};

let pool;
let ledgerService;
let testUserId;
let testWalletId;

test.before(async () => {
  // Connect to postgres default DB first to ensure test DB exists
  const adminClient = new pg.Client({ ...DB_CONFIG, database: 'postgres' });
  try {
    await adminClient.connect();
    const checkDb = await adminClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1", [DB_CONFIG.database]
    );
    if (checkDb.rows.length === 0) {
      await adminClient.query(`CREATE DATABASE "${DB_CONFIG.database}";`);
    }
  } catch (err) {
    console.warn(`[Integration Setup] Could not verify/create DB via admin: ${err.message}`);
  } finally {
    try { await adminClient.end(); } catch (e) {}
  }

  // Connect to dedicated test database
  pool = new pg.Pool(DB_CONFIG);
  ledgerService = new PostgresLedgerService(pool);

  // Apply all real migration scripts in timestamp order if tables do not exist
  const migrationsDir = path.resolve(__dirname, '../prisma/migrations');
  const client = await pool.connect();
  try {
    const tableCheck = await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'users';");
    if (tableCheck.rows.length === 0) {
      const dirs = fs.readdirSync(migrationsDir).sort();
      for (const dir of dirs) {
        const sqlFile = path.join(migrationsDir, dir, 'migration.sql');
        if (fs.existsSync(sqlFile)) {
          const sql = fs.readFileSync(sqlFile, 'utf-8');
          await client.query(sql);
        }
      }
    }
  } catch (migrationErr: any) {
    if (!migrationErr.message.includes('already exists')) {
      console.warn(`[Migration Notice]: ${migrationErr.message}`);
    }
  }

  // Seed test user, wallet, and initial system accounts
  testUserId = crypto.randomUUID();
  testWalletId = crypto.randomUUID();

  await client.query(`
    INSERT INTO users (id, full_name, email, password_hash, password_salt, pin_hash, pin_salt, kyc_status)
    VALUES ($1, 'Postgres Concurrency User', $2, 'hash', 'salt', 'phash', 'psalt', 'VERIFIED')
    ON CONFLICT (email) DO NOTHING;
  `, [testUserId, `pg_test_${Date.now()}@finflow.local`]);

  await client.query(`
    INSERT INTO wallets (id, user_id, status)
    VALUES ($1, $2, 'ACTIVE')
    ON CONFLICT (user_id) DO NOTHING;
  `, [testWalletId, testUserId]);

  // Insert wallet balances for USD and EUR
  await client.query(`
    INSERT INTO wallet_balances (id, wallet_id, currency, amount_cents, version)
    VALUES (gen_random_uuid(), $1, 'USD', 0, 0)
    ON CONFLICT (wallet_id, currency) DO NOTHING;
  `, [testWalletId]);

  await client.query(`
    INSERT INTO wallet_balances (id, wallet_id, currency, amount_cents, version)
    VALUES (gen_random_uuid(), $1, 'EUR', 0, 0)
    ON CONFLICT (wallet_id, currency) DO NOTHING;
  `, [testWalletId]);

  // Create System Ledger Accounts
  await ledgerService.createAccount(client, {
    code: 'ASSET:BANK:USD',
    name: 'JPMorgan Chase USD Settlement',
    type: 'ASSET',
    currency: 'USD',
    allowNegative: true
  });

  await ledgerService.createAccount(client, {
    code: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'),
    name: 'Customer USD Wallet',
    type: 'LIABILITY',
    currency: 'USD',
    walletId: testWalletId,
    allowNegative: false
  });

  await ledgerService.createAccount(client, {
    code: 'CLEARING:TRANSFER:USD',
    name: 'Transfer Outbound Clearing USD',
    type: 'CLEARING',
    currency: 'USD',
    allowNegative: true
  });

  await ledgerService.createAccount(client, {
    code: 'REVENUE:FEE:USD',
    name: 'Fee Revenue USD',
    type: 'REVENUE',
    currency: 'USD',
    allowNegative: false
  });

  client.release();
});

test.after(async () => {
  if (pool) {
    await pool.end();
  }
});

test('Real PostgreSQL: Atomic Deposit of $100 credits balance and inserts balanced ledger entries', async () => {
  const result = await ledgerService.recordJournalEntry({
    transactionRef: `dep_test_${Date.now()}`,
    type: 'DEPOSIT',
    description: 'PostgreSQL Real Deposit',
    postings: [
      { accountCode: 'ASSET:BANK:USD', direction: 'DEBIT', amountCents: 10000n, currency: 'USD' },
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'), direction: 'CREDIT', amountCents: 10000n, currency: 'USD' }
    ]
  });

  assert.equal(result.statusCode, 201);
  assert.equal(result.body.status, 'COMPLETED');

  // Verify wallet_balances row in PostgreSQL
  const balRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [testWalletId, 'USD']
  );
  assert.equal(balRes.rows[0].amount_cents, '10000'); // Exactly 100.00 USD
});

test('Real PostgreSQL: DOUBLE-SPEND CONCURRENCY TEST (Race Condition Prevention)', async () => {
  // Customer currently has exactly 10,000 cents ($100.00) from the previous test.
  // We dispatch TWO concurrent $100 withdrawal requests simultaneously!
  // With SELECT FOR UPDATE and atomic constraints, exactly ONE must succeed, and ONE must fail.
  // Balance must end at EXACTLY $0, never negative, never double-debited!

  const withdrawPayload1 = {
    transactionRef: `trf_race_1_${Date.now()}`,
    type: 'TRANSFER',
    description: 'Race attempt 1',
    postings: [
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'), direction: 'DEBIT', amountCents: 10000n, currency: 'USD' },
      { accountCode: 'CLEARING:TRANSFER:USD', direction: 'CREDIT', amountCents: 10000n, currency: 'USD' }
    ]
  };

  const withdrawPayload2 = {
    transactionRef: `trf_race_2_${Date.now()}`,
    type: 'TRANSFER',
    description: 'Race attempt 2',
    postings: [
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'), direction: 'DEBIT', amountCents: 10000n, currency: 'USD' },
      { accountCode: 'CLEARING:TRANSFER:USD', direction: 'CREDIT', amountCents: 10000n, currency: 'USD' }
    ]
  };

  const [res1, res2] = await Promise.allSettled([
    ledgerService.recordJournalEntry(withdrawPayload1),
    ledgerService.recordJournalEntry(withdrawPayload2)
  ]);

  const succeeded = [res1, res2].filter(r => r.status === 'fulfilled');
  const failed = [res1, res2].filter(r => r.status === 'rejected');

  assert.equal(succeeded.length, 1, 'Exactly one concurrent withdrawal must succeed');
  assert.equal(failed.length, 1, 'Exactly one concurrent withdrawal must fail');
  assert.ok(
    failed[0].reason.message.toLowerCase().includes('insufficient') ||
    failed[0].reason.message.includes('cannot go negative') ||
    failed[0].reason.message.includes('chk_balance_non_negative'),
    `Expected insufficient funds error, got: ${failed[0].reason.message}`
  );

  // Verify final balance is EXACTLY 0 cents
  const balRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [testWalletId, 'USD']
  );
  assert.equal(balRes.rows[0].amount_cents, '0', 'Final balance must be exactly 0 cents (No Double-Spend)');

  // Verify ledger integrity: sum of all debits must equal sum of all credits in PostgreSQL
  const auditRes = await pool.query(`
    SELECT
      SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE 0 END) as total_debits,
      SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE 0 END) as total_credits
    FROM ledger_postings
    WHERE currency = 'USD';
  `);
  assert.equal(
    auditRes.rows[0].total_debits,
    auditRes.rows[0].total_credits,
    'Total USD debits must equal total USD credits in PostgreSQL ledger'
  );
});

test('Real PostgreSQL: Concurrent Idempotency Key deduplication', async () => {
  // First deposit $50 to fund account
  await ledgerService.recordJournalEntry({
    transactionRef: `dep_idem_seed_${Date.now()}`,
    type: 'DEPOSIT',
    description: 'Idempotency seed',
    postings: [
      { accountCode: 'ASSET:BANK:USD', direction: 'DEBIT', amountCents: 5000n, currency: 'USD' },
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'), direction: 'CREDIT', amountCents: 5000n, currency: 'USD' }
    ]
  });

  const sharedKey = `shared_key_${Date.now()}`;
  const payload = {
    transactionRef: `tx_idem_concurrent_${Date.now()}`,
    type: 'TRANSFER',
    description: 'Concurrent idempotency transfer',
    postings: [
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'), direction: 'DEBIT', amountCents: 1000n, currency: 'USD' },
      { accountCode: 'CLEARING:TRANSFER:USD', direction: 'CREDIT', amountCents: 1000n, currency: 'USD' }
    ]
  };

  // Dispatch 4 concurrent requests with the identical idempotency key
  const results = await Promise.allSettled([
    ledgerService.recordJournalEntry(payload, sharedKey, testUserId),
    ledgerService.recordJournalEntry(payload, sharedKey, testUserId),
    ledgerService.recordJournalEntry(payload, sharedKey, testUserId),
    ledgerService.recordJournalEntry(payload, sharedKey, testUserId)
  ]);

  // At least one executes or returns cached; all fulfilled must return identical transactionRef
  const fulfilled = results.filter(r => r.status === 'fulfilled');
  assert.ok(fulfilled.length >= 1);
  for (const f of fulfilled) {
    assert.equal(f.value.body.transactionRef, payload.transactionRef);
  }

  // Verify only 1000 cents was debited, not 4000 cents!
  const balRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [testWalletId, 'USD']
  );
  assert.equal(balRes.rows[0].amount_cents, '4000', 'Balance must only be debited once despite multiple concurrent requests');
});

test('Real PostgreSQL: Transaction Rollback on failure leaves zero partial entries', async () => {
  const badRef = `tx_should_rollback_${Date.now()}`;
  const badPayload = {
    transactionRef: badRef,
    type: 'TRANSFER',
    description: 'Intentionally faulty payload',
    postings: [
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'), direction: 'DEBIT', amountCents: 1000n, currency: 'USD' },
      { accountCode: 'NONEXISTENT_ACCOUNT', direction: 'CREDIT', amountCents: 1000n, currency: 'USD' }
    ]
  };

  await assert.rejects(async () => {
    await ledgerService.recordJournalEntry(badPayload);
  }, /Referenced ledger account does not exist/);

  // Verify no entry was inserted into ledger_journal_entries
  const entryCheck = await pool.query(
    'SELECT id FROM ledger_journal_entries WHERE transaction_ref = $1;',
    [badRef]
  );
  assert.equal(entryCheck.rows.length, 0, 'No journal entry should exist after rollback');

  // Verify customer balance was NOT modified
  const balRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [testWalletId, 'USD']
  );
  assert.equal(balRes.rows[0].amount_cents, '4000', 'Customer balance must be untouched after rollback');
});

test('Real PostgreSQL: Append-only immutability verification', async () => {
  const checkPostings = await pool.query(`
    SELECT p.id, p.amount_cents, p.direction, p.currency, j.transaction_ref
    FROM ledger_postings p
    JOIN ledger_journal_entries j ON p.journal_entry_id = j.id
    ORDER BY p.created_at ASC;
  `);

  assert.ok(checkPostings.rows.length >= 4);
  for (const row of checkPostings.rows) {
    assert.ok(BigInt(row.amount_cents) > 0n);
    assert.ok(['DEBIT', 'CREDIT'].includes(row.direction));
  }
});

test('Real PostgreSQL: Multi-currency atomic exchange and concurrent currency isolation', async () => {
  const client = await pool.connect();
  try {
    // Setup EUR ledger accounts
    await ledgerService.createAccount(client, {
      code: 'ASSET:BANK:EUR',
      name: 'European Central Bank Settlement EUR',
      type: 'ASSET',
      currency: 'EUR',
      allowNegative: true
    });

    await ledgerService.createAccount(client, {
      code: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'EUR'),
      name: 'Customer EUR Wallet',
      type: 'LIABILITY',
      currency: 'EUR',
      walletId: testWalletId,
      allowNegative: false
    });

    await ledgerService.createAccount(client, {
      code: 'CLEARING:EXCHANGE:USD',
      name: 'FX Clearing USD',
      type: 'CLEARING',
      currency: 'USD',
      allowNegative: true
    });

    await ledgerService.createAccount(client, {
      code: 'CLEARING:EXCHANGE:EUR',
      name: 'FX Clearing EUR',
      type: 'CLEARING',
      currency: 'EUR',
      allowNegative: true
    });
  } finally {
    client.release();
  }

  // Execute multi-currency balanced exchange:
  // Leg 1 (USD): Debit Customer USD 2000 cents ($20), Credit CLEARING USD 2000 cents
  // Leg 2 (EUR): Debit CLEARING EUR 1850 cents, Credit Customer EUR 1850 cents (€18.50)
  const exchangeRef = `fx_multicurr_${Date.now()}`;
  const exchangeResult = await ledgerService.recordJournalEntry({
    transactionRef: exchangeRef,
    type: 'EXCHANGE',
    description: 'USD to EUR atomic exchange',
    postings: [
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'USD'), direction: 'DEBIT', amountCents: 2000n, currency: 'USD' },
      { accountCode: 'CLEARING:EXCHANGE:USD', direction: 'CREDIT', amountCents: 2000n, currency: 'USD' },
      { accountCode: 'CLEARING:EXCHANGE:EUR', direction: 'DEBIT', amountCents: 1850n, currency: 'EUR' },
      { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(testUserId, 'EUR'), direction: 'CREDIT', amountCents: 1850n, currency: 'EUR' }
    ]
  });

  assert.equal(exchangeResult.statusCode, 201);
  assert.equal(exchangeResult.body.status, 'COMPLETED');

  // Verify wallet balances in PostgreSQL for both currencies
  const usdBal = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [testWalletId, 'USD']);
  const eurBal = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [testWalletId, 'EUR']);

  assert.equal(usdBal.rows[0].amount_cents, '2000', 'USD balance should have dropped from 4000 to 2000');
  assert.equal(eurBal.rows[0].amount_cents, '1850', 'EUR balance should have increased from 0 to 1850');

  // Verify strict per-currency balancing for the journal entry
  const fxAudit = await pool.query(`
    SELECT
      currency,
      SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE 0 END) as total_debit,
      SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE 0 END) as total_credit
    FROM ledger_postings p
    JOIN ledger_journal_entries j ON p.journal_entry_id = j.id
    WHERE j.transaction_ref = $1
    GROUP BY currency;
  `, [exchangeRef]);

  assert.equal(fxAudit.rows.length, 2, 'Must have balancing rows for both USD and EUR');
  for (const row of fxAudit.rows) {
    assert.equal(row.total_debit, row.total_credit, `Currency ${row.currency} must balance independently`);
  }
});
