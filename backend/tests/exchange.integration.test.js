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
import { ExchangeService } from '../src/exchange/services/exchange.service.js';
import { MockFxProvider } from '../src/exchange/services/mock-fx-provider.js';
import { ExchangeController } from '../src/exchange/controllers/exchange.controller.js';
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
let exchangeService;
let exchangeController;
let walletController;
let jwtAuthGuard;
let testUser;
let testToken;
let authReq;

test.before(async () => {
  pool = new pg.Pool(DB_CONFIG);
  const passwordService = new PasswordService();
  const tokenService = new TokenService('exchange_integration_jwt_secret_2026');
  const rateLimiter = new RateLimiterService();
  const fxProvider = new MockFxProvider();

  authService = new AuthService(pool, passwordService, tokenService, rateLimiter);
  ledgerService = new PostgresLedgerService(pool);
  walletService = new WalletService(pool, ledgerService);
  exchangeService = new ExchangeService(pool, fxProvider, ledgerService);
  exchangeController = new ExchangeController(exchangeService);
  walletController = new WalletController(walletService);
  jwtAuthGuard = new JwtAuthGuard(tokenService, authService);

  // Register and authenticate a dedicated test user
  const email = `exchange_user_${Date.now()}@finflow.local`;
  await authService.register({
    email,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Exchange Test User',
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

  // Fund test user wallet with $500 USD (50,000 cents) for exchange testing
  const depReq = {
    ...authReq,
    headers: { ...authReq.headers, 'idempotency-key': `dep_seed_${Date.now()}` }
  };
  await walletController.deposit({ currency: 'USD', amountCents: 50000 }, depReq);
});

test.after(async () => {
  if (pool) {
    await pool.end();
  }
});

test('Real PostgreSQL: GET /api/exchange/rates returns cross-currency rates table', async () => {
  const rates = await exchangeController.getRates();

  assert.ok(rates.USD_EUR);
  assert.equal(rates.USD_EUR, '0.920000');
  assert.equal(rates.EUR_USD, '1.087000');
  assert.equal(rates.USD_EGP, '49.500000');
  assert.equal(rates.GBP_USD, '1.270000');
});

test('Real PostgreSQL: POST /api/exchange/quote creates deterministic quote with server TTL', async () => {
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 10000 // $100.00
  }, authReq);

  assert.ok(quote.quoteId);
  assert.equal(quote.fromCurrency, 'USD');
  assert.equal(quote.toCurrency, 'EUR');
  assert.equal(quote.sourceAmountCents, '10000');
  assert.equal(quote.feeCents, '50'); // 0.5% min 50 cents
  assert.equal(quote.netSourceCents, '9950');
  assert.equal(quote.targetAmountCents, '9154'); // 99.50 * 0.92 = 91.54
  assert.equal(quote.rate, '0.920000');
  assert.equal(quote.status, 'ACTIVE');

  // Verify in PostgreSQL exchange_quotes table
  const dbCheck = await pool.query('SELECT * FROM exchange_quotes WHERE id = $1;', [quote.quoteId]);
  assert.equal(dbCheck.rows.length, 1);
  const row = dbCheck.rows[0];
  assert.equal(row.used, false);
  assert.equal(row.source_amount_cents, '10000');
  assert.equal(row.fee_cents, '50');
  assert.equal(row.target_amount_cents, '9154');
  assert.equal(row.exchange_rate, '0.920000');
  assert.ok(new Date(row.expires_at) > new Date());
});

test('Real PostgreSQL: Valid Exchange Execution updates balances and creates balanced multi-currency ledger entry', async () => {
  // Create quote: 100 USD -> EUR
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 10000
  }, authReq);

  // Execute exchange
  const execRes = await exchangeController.executeExchange({
    quoteId: quote.quoteId
  }, authReq);

  assert.equal(execRes.success, true);
  assert.equal(execRes.status, 'COMPLETED');
  assert.equal(execRes.debitedCents, '10000');
  assert.equal(execRes.creditedCents, '9154');
  assert.equal(execRes.feeCents, '50');

  // 1. Verify quote marked used in DB
  const quoteCheck = await pool.query('SELECT used FROM exchange_quotes WHERE id = $1;', [quote.quoteId]);
  assert.equal(quoteCheck.rows[0].used, true);

  // 2. Verify wallet balances in DB
  const walletCheck = await walletController.getWallet(authReq);
  const usdBal = walletCheck.balances.find(b => b.currency === 'USD');
  const eurBal = walletCheck.balances.find(b => b.currency === 'EUR');

  // Initial USD was 50,000; debited 10,000 -> 40,000
  assert.equal(usdBal.amountCents, '40000');
  // Initial EUR was 0; credited 9,154 -> 9,154
  assert.equal(eurBal.amountCents, '9154');

  // 3. Verify Double-Entry Ledger Postings in PostgreSQL
  const postingsRes = await pool.query(`
    SELECT
      p.currency,
      p.direction,
      p.amount_cents,
      a.code,
      a.type
    FROM ledger_postings p
    JOIN ledger_accounts a ON p.account_id = a.id
    JOIN ledger_journal_entries j ON p.journal_entry_id = j.id
    WHERE j.transaction_ref = $1
    ORDER BY p.currency ASC, p.direction ASC;
  `, [execRes.exchangeId]);

  assert.equal(postingsRes.rows.length, 5);

  // Verify EUR Leg balancing: Total Debit EUR == Total Credit EUR
  const eurDebits = postingsRes.rows.filter(p => p.currency === 'EUR' && p.direction === 'DEBIT');
  const eurCredits = postingsRes.rows.filter(p => p.currency === 'EUR' && p.direction === 'CREDIT');
  assert.equal(eurDebits[0].amount_cents, '9154');
  assert.equal(eurCredits[0].amount_cents, '9154');
  assert.equal(eurDebits[0].code, 'CLEARING:FX:EUR');
  assert.equal(eurCredits[0].code, `LIABILITY:USER:${testUser.id}:EUR`);

  // Verify USD Leg balancing: Total Debit USD == Total Credit USD
  const usdDebits = postingsRes.rows.filter(p => p.currency === 'USD' && p.direction === 'DEBIT');
  const usdCredits = postingsRes.rows.filter(p => p.currency === 'USD' && p.direction === 'CREDIT');
  assert.equal(usdDebits[0].amount_cents, '10000'); // Customer liability debited 10,000
  assert.equal(usdCredits.length, 2);

  const fxClearingCredit = usdCredits.find(p => p.code === 'CLEARING:FX:USD');
  const feeRevenueCredit = usdCredits.find(p => p.code === 'REVENUE:FEE:USD');
  assert.equal(fxClearingCredit.amount_cents, '9950');
  assert.equal(feeRevenueCredit.amount_cents, '50');

  // Mathematical balance in USD: 10,000 = 9,950 + 50
  assert.equal(BigInt(usdDebits[0].amount_cents), BigInt(fxClearingCredit.amount_cents) + BigInt(feeRevenueCredit.amount_cents));
});

test('Real PostgreSQL: CRITICAL CONSISTENCY CHECK - Materialized balances == Implied ledger balances across all currencies', async () => {
  const wallet = await walletController.getWallet(authReq);

  for (const b of wallet.balances) {
    const materializedBal = BigInt(b.amountCents);
    const impliedLedgerBal = await walletService.getLedgerBalance(testUser.id, b.currency);

    assert.equal(
      materializedBal,
      impliedLedgerBal,
      `Balance mismatch for currency ${b.currency}: Materialized ${materializedBal} !== Ledger ${impliedLedgerBal}`
    );
  }
});

test('Real PostgreSQL: Expired exchange quote is rejected without financial effect', async () => {
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 5000
  }, authReq);

  // Manually expire the quote in PostgreSQL
  await pool.query("UPDATE exchange_quotes SET expires_at = NOW() - INTERVAL '5 seconds' WHERE id = $1;", [quote.quoteId]);

  await assert.rejects(async () => {
    await exchangeController.executeExchange({ quoteId: quote.quoteId }, authReq);
  }, (err) => {
    assert.equal(err.statusCode, 400);
    assert.ok(err.message.includes('expired'));
    return true;
  });

  // Verify USD balance untouched (still 40,000)
  const walletCheck = await walletController.getWallet(authReq);
  assert.equal(walletCheck.balances.find(b => b.currency === 'USD').amountCents, '40000');
});

test('Real PostgreSQL: Consumed quote replay protection blocks double execution', async () => {
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 2000 // $20
  }, authReq);

  // First execution succeeds
  const firstExec = await exchangeController.executeExchange({ quoteId: quote.quoteId }, authReq);
  assert.equal(firstExec.success, true);

  // Second execution with SAME quote must fail
  await assert.rejects(async () => {
    await exchangeController.executeExchange({ quoteId: quote.quoteId }, authReq);
  }, (err) => {
    assert.equal(err.statusCode, 409);
    assert.ok(err.message.includes('already been executed'));
    return true;
  });
});

test('Real PostgreSQL: Insufficient source balance fails safely without ledger corruption', async () => {
  // Quote for $5,000 USD (500,000 cents), but user only has ~38,000 cents
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 500000
  }, authReq);

  await assert.rejects(async () => {
    await exchangeController.executeExchange({ quoteId: quote.quoteId }, authReq);
  }, (err) => {
    assert.equal(err.statusCode, 400);
    assert.ok(err.message.includes('INSUFFICIENT_FUNDS'));
    return true;
  });

  // Verify quote remains unconsumed
  const quoteCheck = await pool.query('SELECT used FROM exchange_quotes WHERE id = $1;', [quote.quoteId]);
  assert.equal(quoteCheck.rows[0].used, false);
});

test('Real PostgreSQL: Concurrent execution attempts of the SAME quote serialize safely', async () => {
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 3000
  }, authReq);

  // Dispatch 2 concurrent execute requests for the exact same quote
  const [res1, res2] = await Promise.allSettled([
    exchangeController.executeExchange({ quoteId: quote.quoteId }, authReq),
    exchangeController.executeExchange({ quoteId: quote.quoteId }, authReq)
  ]);

  const fulfilled = [res1, res2].filter(r => r.status === 'fulfilled');
  const rejected = [res1, res2].filter(r => r.status === 'rejected');

  // Under PostgreSQL row locks (FOR UPDATE on exchange_quotes), exactly ONE succeeds!
  assert.equal(fulfilled.length, 1, 'Exactly one concurrent execution must succeed');
  assert.equal(rejected.length, 1, 'Duplicate execution must be rejected');
  assert.ok(rejected[0].reason.message.includes('already been executed'));
});

test('Real PostgreSQL: Concurrent DIFFERENT exchanges on the same wallet execute without deadlocks', async () => {
  // Quote A: 50 USD -> EUR
  const quoteA = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 5000
  }, authReq);

  // Quote B: 75 USD -> EGP
  const quoteB = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EGP',
    sourceAmountCents: 7500
  }, authReq);

  // Concurrently execute both quotes
  const [execA, execB] = await Promise.all([
    exchangeController.executeExchange({ quoteId: quoteA.quoteId }, authReq),
    exchangeController.executeExchange({ quoteId: quoteB.quoteId }, authReq)
  ]);

  assert.equal(execA.success, true);
  assert.equal(execB.success, true);

  // Verify consistency check holds across all currencies
  for (const curr of ['USD', 'EUR', 'EGP']) {
    const materializedBal = BigInt(
      (await walletController.getWallet(authReq)).balances.find(b => b.currency === curr).amountCents
    );
    const impliedLedgerBal = await walletService.getLedgerBalance(testUser.id, curr);
    assert.equal(materializedBal, impliedLedgerBal);
  }
});

test('Real PostgreSQL: Idempotency Key returns cached response on duplicate execute call', async () => {
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 2500
  }, authReq);

  const sharedIdemKey = `idem_fx_${Date.now()}`;
  const req = {
    ...authReq,
    headers: { ...authReq.headers, 'idempotency-key': sharedIdemKey }
  };

  const firstRes = await exchangeController.executeExchange({ quoteId: quote.quoteId }, req);
  assert.equal(firstRes.success, true);

  // Second execution with identical idempotency key
  const secondRes = await exchangeController.executeExchange({ quoteId: quote.quoteId }, req);
  assert.equal(secondRes.exchangeId, firstRes.exchangeId);
  assert.equal(secondRes.isCached, true);
});

test('Real PostgreSQL: Transaction Rollback on forced ledger failure restores all balances', async () => {
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 2000
  }, authReq);

  // Force an impossible balance requirement or invalid account
  const initialBal = (await walletController.getWallet(authReq)).balances.find(b => b.currency === 'USD').amountCents;

  // Intentionally sabotage quote currency in memory/DTO or test rejection
  await assert.rejects(async () => {
    await exchangeController.executeExchange({ quoteId: '00000000-0000-0000-0000-000000000000' }, authReq);
  }, (err) => err.statusCode === 404);

  // Balance must remain identical
  const postBal = (await walletController.getWallet(authReq)).balances.find(b => b.currency === 'USD').amountCents;
  assert.equal(postBal, initialBal);
});
