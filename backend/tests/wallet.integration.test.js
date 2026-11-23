import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import crypto from 'node:crypto';
import { AuthService } from '../src/auth/services/auth.service.js';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { PostgresLedgerService } from '../src/ledger/postgres-ledger.service.js';
import { WalletService } from '../src/wallet/services/wallet.service.js';
import { WalletController } from '../src/wallet/controllers/wallet.controller.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';

// Dedicated FinFlow test database configuration
const DB_CONFIG = {
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || process.env.USER || 'mac',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'finflow_test_db'
};

let pool;
let authService;
let ledgerService;
let walletService;
let walletController;
let jwtAuthGuard;
let testUser;
let testToken;
let authReq;

test.before(async () => {
  pool = new pg.Pool(DB_CONFIG);
  const passwordService = new PasswordService();
  const tokenService = new TokenService('wallet_integration_jwt_secret_2026');
  const rateLimiter = new RateLimiterService();

  authService = new AuthService(pool, passwordService, tokenService, rateLimiter);
  ledgerService = new PostgresLedgerService(pool);
  walletService = new WalletService(pool, ledgerService);
  walletController = new WalletController(walletService);
  jwtAuthGuard = new JwtAuthGuard(tokenService, authService);

  // Register and authenticate a dedicated test user
  const email = `wallet_user_${Date.now()}@finflow.local`;
  const regRes = await authService.register({
    email,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Wallet Test User',
    pin: '1234'
  });

  const loginRes = await authService.login({
    email,
    password: 'StrongP@ssw0rd2026!'
  });

  testUser = loginRes.user;
  testToken = loginRes.accessToken;

  authReq = {
    user: {
      sub: testUser.id,
      email: testUser.email,
      sessionId: tokenService.verifyAccessToken(testToken).sessionId,
      kycStatus: testUser.kycStatus
    },
    headers: {
      authorization: `Bearer ${testToken}`
    }
  };
});

test.after(async () => {
  if (pool) {
    await pool.end();
  }
});

test('Real PostgreSQL: GET /api/wallet returns 4 currency balances in minor units', async () => {
  const wallet = await walletController.getWallet(authReq);

  assert.ok(wallet.walletId);
  assert.equal(wallet.userId, testUser.id);
  assert.equal(wallet.status, 'ACTIVE');
  assert.equal(wallet.balances.length, 4);

  const currencies = wallet.balances.map(b => b.currency).sort();
  assert.deepEqual(currencies, ['EGP', 'EUR', 'GBP', 'USD']);

  for (const b of wallet.balances) {
    assert.equal(b.amountCents, '0');
    assert.equal(b.formatted, '0.00');
  }
});

test('Real PostgreSQL: Normal Deposit of $100 creates balanced double-entry ledger entry', async () => {
  const depositKey = `dep_norm_${Date.now()}`;
  const req = {
    ...authReq,
    headers: { ...authReq.headers, 'idempotency-key': depositKey }
  };

  const res = await walletController.deposit({ currency: 'USD', amountCents: 10000 }, req);

  assert.equal(res.success, true);
  assert.equal(res.currency, 'USD');
  assert.equal(res.depositedAmountCents, '10000');
  assert.equal(res.currentBalanceCents, '10000');
  assert.equal(res.status, 'COMPLETED');
  assert.equal(res.isCached, false);

  // 1. Verify in PostgreSQL: wallet_balances row
  const balCheck = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [res.walletId, 'USD']
  );
  assert.equal(balCheck.rows[0].amount_cents, '10000');

  // 2. Verify in PostgreSQL: ledger_journal_entries row
  const entryCheck = await pool.query(
    'SELECT type, description FROM ledger_journal_entries WHERE transaction_ref = $1;',
    [res.transactionRef]
  );
  assert.equal(entryCheck.rows.length, 1);
  assert.equal(entryCheck.rows[0].type, 'DEPOSIT');

  // 3. Verify in PostgreSQL: Double-entry balanced postings (DEBIT ASSET == CREDIT LIABILITY)
  const postingsCheck = await pool.query(`
    SELECT
      p.direction,
      p.amount_cents,
      p.currency,
      a.code,
      a.type
    FROM ledger_postings p
    JOIN ledger_accounts a ON p.account_id = a.id
    JOIN ledger_journal_entries j ON p.journal_entry_id = j.id
    WHERE j.transaction_ref = $1
    ORDER BY p.direction ASC;
  `, [res.transactionRef]);

  assert.equal(postingsCheck.rows.length, 2);

  const creditPosting = postingsCheck.rows.find(p => p.direction === 'CREDIT');
  const debitPosting = postingsCheck.rows.find(p => p.direction === 'DEBIT');

  assert.ok(creditPosting);
  assert.ok(debitPosting);
  assert.equal(creditPosting.amount_cents, '10000');
  assert.equal(debitPosting.amount_cents, '10000');
  assert.equal(creditPosting.code, `LIABILITY:USER:${testUser.id}:USD`);
  assert.equal(debitPosting.code, 'ASSET:BANK:USD');
});

test('Real PostgreSQL: CRITICAL CONSISTENCY CHECK - Materialized balance == Implied ledger balance', async () => {
  // Query Materialized Balance from wallet_balances
  const wallet = await walletController.getWallet(authReq);
  const usdBalObj = wallet.balances.find(b => b.currency === 'USD');
  const materializedBalance = BigInt(usdBalObj.amountCents);

  // Query Implied Balance from Ledger Postings (SUM(CREDIT) - SUM(DEBIT))
  const impliedLedgerBalance = await walletService.getLedgerBalance(testUser.id, 'USD');

  // MATHEMATICAL INVARIANT: Must be 100% strictly equal!
  assert.equal(
    materializedBalance,
    impliedLedgerBalance,
    `Materialized balance (${materializedBalance}) MUST equal ledger balance (${impliedLedgerBalance})`
  );
  assert.equal(materializedBalance, 10000n);
});

test('Real PostgreSQL: Duplicate Deposit with same Idempotency-Key returns cached result', async () => {
  const sharedKey = `dep_duplicate_${Date.now()}`;
  const req = {
    ...authReq,
    headers: { ...authReq.headers, 'idempotency-key': sharedKey }
  };

  // First execution
  const firstRes = await walletController.deposit({ currency: 'USD', amountCents: 5000 }, req);
  assert.equal(firstRes.depositedAmountCents, '5000');
  assert.equal(firstRes.currentBalanceCents, '15000'); // 10,000 + 5,000

  // Second execution with identical key
  const secondRes = await walletController.deposit({ currency: 'USD', amountCents: 5000 }, req);
  assert.equal(secondRes.transactionRef, firstRes.transactionRef);
  assert.equal(secondRes.isCached, true);

  // Verify wallet balance in DB did NOT double-credit! (Must stay 15,000, not 20,000)
  const walletCheck = await walletController.getWallet(authReq);
  const usdBal = walletCheck.balances.find(b => b.currency === 'USD');
  assert.equal(usdBal.amountCents, '15000');

  // Verify consistency check holds
  const ledgerBalance = await walletService.getLedgerBalance(testUser.id, 'USD');
  assert.equal(BigInt(usdBal.amountCents), ledgerBalance);
});

test('Real PostgreSQL: Concurrent same-idempotency deposit requests commit exactly once', async () => {
  const concurrentKey = `dep_concurrent_same_${Date.now()}`;
  const req = {
    ...authReq,
    headers: { ...authReq.headers, 'idempotency-key': concurrentKey }
  };

  // Dispatch 4 concurrent requests with identical key simultaneously
  const results = await Promise.allSettled([
    walletController.deposit({ currency: 'USD', amountCents: 3000 }, req),
    walletController.deposit({ currency: 'USD', amountCents: 3000 }, req),
    walletController.deposit({ currency: 'USD', amountCents: 3000 }, req),
    walletController.deposit({ currency: 'USD', amountCents: 3000 }, req)
  ]);

  const fulfilled = results.filter(r => r.status === 'fulfilled');
  assert.ok(fulfilled.length >= 1);

  // All fulfilled must return identical transactionRef
  const expectedRef = `dep_${testUser.id}_${concurrentKey}`;
  for (const f of fulfilled) {
    assert.equal(f.value.transactionRef, expectedRef);
  }

  // Balance must have increased by exactly 3,000 cents (15,000 + 3,000 = 18,000 cents)
  const walletCheck = await walletController.getWallet(authReq);
  const usdBal = walletCheck.balances.find(b => b.currency === 'USD');
  assert.equal(usdBal.amountCents, '18000', 'Balance must only increment once despite 4 concurrent requests');

  // Consistency check
  const ledgerBalance = await walletService.getLedgerBalance(testUser.id, 'USD');
  assert.equal(BigInt(usdBal.amountCents), ledgerBalance);
});

test('Real PostgreSQL: Concurrent different deposits both succeed safely and balance accurately', async () => {
  const key1 = `dep_diff_1_${Date.now()}`;
  const key2 = `dep_diff_2_${Date.now()}`;

  const req1 = { ...authReq, headers: { ...authReq.headers, 'idempotency-key': key1 } };
  const req2 = { ...authReq, headers: { ...authReq.headers, 'idempotency-key': key2 } };

  // Dispatch 2 concurrent deposits for $20 (2,000 cents) and $40 (4,000 cents)
  const [res1, res2] = await Promise.all([
    walletController.deposit({ currency: 'USD', amountCents: 2000 }, req1),
    walletController.deposit({ currency: 'USD', amountCents: 4000 }, req2)
  ]);

  assert.equal(res1.success, true);
  assert.equal(res2.success, true);

  // Final balance must be 18,000 + 2,000 + 4,000 = 24,000 cents
  const walletCheck = await walletController.getWallet(authReq);
  const usdBal = walletCheck.balances.find(b => b.currency === 'USD');
  assert.equal(usdBal.amountCents, '24000');

  // Consistency check
  const ledgerBalance = await walletService.getLedgerBalance(testUser.id, 'USD');
  assert.equal(BigInt(usdBal.amountCents), ledgerBalance);
});

test('Real PostgreSQL: Multi-Currency Deposits (EUR, EGP, GBP) and independent ledger balancing', async () => {
  // Deposit EUR 50 (5,000 cents)
  const reqEUR = { ...authReq, headers: { ...authReq.headers, 'idempotency-key': `dep_eur_${Date.now()}` } };
  const resEUR = await walletController.deposit({ currency: 'EUR', amountCents: 5000 }, reqEUR);
  assert.equal(resEUR.currentBalanceCents, '5000');

  // Deposit EGP 1000 (100,000 cents)
  const reqEGP = { ...authReq, headers: { ...authReq.headers, 'idempotency-key': `dep_egp_${Date.now()}` } };
  const resEGP = await walletController.deposit({ currency: 'EGP', amountCents: 100000 }, reqEGP);
  assert.equal(resEGP.currentBalanceCents, '100000');

  // Deposit GBP 25 (2,500 cents)
  const reqGBP = { ...authReq, headers: { ...authReq.headers, 'idempotency-key': `dep_gbp_${Date.now()}` } };
  const resGBP = await walletController.deposit({ currency: 'GBP', amountCents: 2500 }, reqGBP);
  assert.equal(resGBP.currentBalanceCents, '2500');

  // Check each currency consistency independently
  const eurLedger = await walletService.getLedgerBalance(testUser.id, 'EUR');
  const egpLedger = await walletService.getLedgerBalance(testUser.id, 'EGP');
  const gbpLedger = await walletService.getLedgerBalance(testUser.id, 'GBP');

  assert.equal(eurLedger, 5000n, 'EUR ledger balance must be 5000');
  assert.equal(egpLedger, 100000n, 'EGP ledger balance must be 100000');
  assert.equal(gbpLedger, 2500n, 'GBP ledger balance must be 2500');

  // Full wallet check
  const wallet = await walletController.getWallet(authReq);
  assert.equal(wallet.balances.find(b => b.currency === 'EUR').amountCents, '5000');
  assert.equal(wallet.balances.find(b => b.currency === 'EGP').amountCents, '100000');
  assert.equal(wallet.balances.find(b => b.currency === 'GBP').amountCents, '2500');
  assert.equal(wallet.balances.find(b => b.currency === 'USD').amountCents, '24000');
});

test('Real PostgreSQL: Rejects invalid amounts and missing idempotency key without financial effect', async () => {
  const req = { ...authReq, headers: { ...authReq.headers, 'idempotency-key': `dep_bad_${Date.now()}` } };

  // Zero amount
  await assert.rejects(async () => {
    await walletController.deposit({ currency: 'USD', amountCents: 0 }, req);
  }, (err) => err.statusCode === 400);

  // Negative amount
  await assert.rejects(async () => {
    await walletController.deposit({ currency: 'USD', amountCents: -500 }, req);
  }, (err) => err.statusCode === 400);

  // Float amount
  await assert.rejects(async () => {
    await walletController.deposit({ currency: 'USD', amountCents: 10.5 }, req);
  }, (err) => err.statusCode === 400);

  // Missing idempotency key
  const reqNoKey = { ...authReq, headers: { authorization: `Bearer ${testToken}` } };
  await assert.rejects(async () => {
    await walletController.deposit({ currency: 'USD', amountCents: 1000 }, reqNoKey);
  }, (err) => err.statusCode === 400);

  // Verify USD balance untouched
  const wallet = await walletController.getWallet(authReq);
  assert.equal(wallet.balances.find(b => b.currency === 'USD').amountCents, '24000');
});

test('Real PostgreSQL: Unauthorized wallet access is rejected', async () => {
  // Missing req.user
  await assert.rejects(async () => {
    await walletController.getWallet({});
  }, (err) => err.statusCode === 401);

  await assert.rejects(async () => {
    await walletController.deposit({ currency: 'USD', amountCents: 1000 }, {});
  }, (err) => err.statusCode === 401);
});

test('Real PostgreSQL: Transaction Rollback on forced ledger failure leaves zero balance change', async () => {
  const badKey = `dep_rollback_${Date.now()}`;
  const req = { ...authReq, headers: { ...authReq.headers, 'idempotency-key': badKey } };

  // Intentionally pass an un-supported / broken payload to ledgerService directly or test failure
  const badJournal = {
    transactionRef: `dep_broken_${Date.now()}`,
    type: 'DEPOSIT',
    description: 'Broken deposit',
    postings: [
      { accountCode: 'ASSET:BANK:USD', direction: 'DEBIT', amountCents: 1000n, currency: 'USD' },
      { accountCode: 'NONEXISTENT_LEDGER_ACCOUNT', direction: 'CREDIT', amountCents: 1000n, currency: 'USD' }
    ]
  };

  await assert.rejects(async () => {
    await ledgerService.recordJournalEntry(badJournal, badKey, testUser.id);
  }, /Referenced ledger account does not exist/);

  // Verify no journal entry committed
  const checkEntry = await pool.query(
    'SELECT 1 FROM ledger_journal_entries WHERE transaction_ref = $1;',
    [badJournal.transactionRef]
  );
  assert.equal(checkEntry.rows.length, 0);

  // Verify USD balance untouched
  const wallet = await walletController.getWallet(authReq);
  assert.equal(wallet.balances.find(b => b.currency === 'USD').amountCents, '24000');
});
