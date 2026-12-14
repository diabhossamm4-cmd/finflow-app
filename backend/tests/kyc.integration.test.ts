import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import crypto from 'node:crypto';

import { AuthService } from '../src/auth/services/auth.service.js';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { PostgresLedgerService } from '../src/ledger/postgres-ledger.service.js';
import { WalletService } from '../src/wallet/services/wallet.service.js';
import { BeneficiaryService } from '../src/beneficiary/services/beneficiary.service.js';
import { TransferService } from '../src/transfer/services/transfer.service.js';
import { TransferController } from '../src/transfer/controllers/transfer.controller.js';
import { KycLimitService } from '../src/kyc/services/kyc-limit.service.js';
import { KycService } from '../src/kyc/services/kyc.service.js';
import { KycController } from '../src/kyc/controllers/kyc.controller.js';
import { ExchangeService } from '../src/exchange/services/exchange.service.js';
import { ExchangeController } from '../src/exchange/controllers/exchange.controller.js';
import { MockFxProvider } from '../src/exchange/services/mock-fx-provider.js';

const DB_CONFIG = {
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'mac',
  database: process.env.PGDATABASE || 'finflow_test_db'
};

let pool;
let authService;
let ledgerService;
let walletService;
let beneficiaryService;
let kycLimitService;
let kycService;
let kycController;
let transferService;
let transferController;
let exchangeService;
let exchangeController;

before(async () => {
  pool = new pg.Pool(DB_CONFIG);

  const passwordService = new PasswordService();
  const tokenService = new TokenService('kyc_test_jwt_secret_finflow_production_2026_at_least_32_chars');
  const rateLimiter = new RateLimiterService(100, 60);

  authService = new AuthService(pool, passwordService, tokenService, rateLimiter);
  ledgerService = new PostgresLedgerService(pool);
  walletService = new WalletService(pool, ledgerService);
  beneficiaryService = new BeneficiaryService(pool);

  kycLimitService = new KycLimitService(pool);
  kycService = new KycService(pool, kycLimitService);
  kycController = new KycController(kycService);

  transferService = new TransferService(pool, ledgerService, passwordService, undefined, kycLimitService);
  transferController = new TransferController(transferService);

  const fxProvider = new MockFxProvider();
  exchangeService = new ExchangeService(pool, fxProvider, ledgerService, undefined, kycLimitService);
  exchangeController = new ExchangeController(exchangeService);
});

after(async () => {
  if (pool) {
    await pool.end();
  }
});

// Helper to register user and deposit funds
async function setupTestUser(namePrefix, initialDepositCents = 200000) {
  const email = `${namePrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@finflow.local`;
  const pin = '1234';

  const regRes = await authService.register({
    email,
    password: 'StrongP@ssw0rd2026!',
    fullName: `${namePrefix} User`,
    pin
  });

  const userId = regRes.user.id;

  // Deposit funds to wallet
  if (initialDepositCents > 0) {
    await walletService.deposit(userId, { currency: 'USD', amountCents: initialDepositCents }, `dep_${userId}_${Date.now()}`);
  }

  // Add bank beneficiary
  const benRes = await beneficiaryService.createBeneficiary(userId, {
    name: 'External Bank Recipient',
    type: 'BANK',
    accountIdentifier: 'US89370400440532013000',
    country: 'USA',
    currency: 'USD',
    bankName: 'Chase Bank'
  });

  const req = { user: { sub: userId, email }, headers: {} };

  return { userId, email, pin, beneficiaryId: benRes.beneficiary.id, req };
}

function makeReq(userReq, idempotencyKey) {
  return {
    ...userReq,
    headers: {
      ...(userReq.headers || {}),
      'Idempotency-Key': idempotencyKey || `idem_${Date.now()}_${Math.random().toString(36).substring(7)}`
    }
  };
}

test('Real PostgreSQL: 1. Newly registered user starts as UNVERIFIED (NOT_STARTED) with correct tier limits', async () => {
  const { req } = await setupTestUser('kyc_initial');

  const statusRes = await kycController.getStatus(req);

  // Backward compatibility with Phase 1
  assert.equal(statusRes.status, 'NOT_STARTED');
  assert.equal(statusRes.kyc_status, 'NOT_STARTED');
  assert.equal(statusRes.tier, 'UNVERIFIED');
  assert.equal(statusRes.documentType, null);
  assert.equal(statusRes.documentRefMasked, null);

  // Limits verification
  assert.ok(statusRes.limits.USD);
  assert.equal(statusRes.limits.USD.perTransactionLimitCents, '50000'); // $500.00
  assert.equal(statusRes.limits.USD.dailyLimitCents, '100000');         // $1,000.00
  assert.equal(statusRes.limits.USD.monthlyLimitCents, '500000');       // $5,000.00
  assert.equal(statusRes.limits.USD.currentDailyUsageCents, '0');
  assert.equal(statusRes.limits.USD.remainingDailyCents, '100000');
});

test('Real PostgreSQL: 2. POST /api/kyc/submit upgrades user to VERIFIED and records audit log', async () => {
  const { userId, req } = await setupTestUser('kyc_submit_test');

  const submitRes = await kycController.submitKyc({
    document_type: 'PASSPORT',
    document_number: 'P987654321'
  }, req);

  // Response verification
  assert.equal(submitRes.status, 'VERIFIED');
  assert.equal(submitRes.kyc_status, 'VERIFIED');
  assert.equal(submitRes.tier, 'VERIFIED');
  assert.equal(submitRes.message, 'Simulated KYC verification approved');
  assert.equal(submitRes.documentType, 'PASSPORT');

  // Verify database record
  const userDb = await pool.query('SELECT kyc_status, kyc_document_type FROM users WHERE id = $1;', [userId]);
  assert.equal(userDb.rows[0].kyc_status, 'VERIFIED');
  assert.equal(userDb.rows[0].kyc_document_type, 'PASSPORT');

  // Verify Audit Log entry
  const auditRes = await pool.query(
    `SELECT action, payload FROM audit_logs WHERE user_id = $1 AND action = 'KYC_SUBMITTED';`,
    [userId]
  );
  assert.equal(auditRes.rows.length, 1);
  const audit = auditRes.rows[0];
  assert.equal(audit.action, 'KYC_SUBMITTED');
  assert.equal(audit.payload.documentType, 'PASSPORT');
  assert.ok(audit.payload.documentNumberMasked.includes('***'));

  // Status endpoint now reflects VERIFIED tier
  const statusRes = await kycController.getStatus(req);
  assert.equal(statusRes.status, 'VERIFIED');
  assert.equal(statusRes.tier, 'VERIFIED');
  assert.equal(statusRes.limits.USD.perTransactionLimitCents, '500000'); // $5,000.00
  assert.equal(statusRes.limits.USD.dailyLimitCents, '1000000');         // $10,000.00
});

test('Real PostgreSQL: 3. Unauthenticated request to /api/kyc/status and /api/kyc/submit fails with 401', async () => {
  await assert.rejects(async () => {
    await kycController.getStatus({});
  }, (err) => {
    assert.equal(err.statusCode, 401);
    return true;
  });

  await assert.rejects(async () => {
    await kycController.submitKyc({ documentType: 'PASSPORT', documentNumber: '12345' }, {});
  }, (err) => {
    assert.equal(err.statusCode, 401);
    return true;
  });
});

test('Real PostgreSQL: 4. Malformed KYC submission rejected with 400', async () => {
  const { req } = await setupTestUser('kyc_bad_submit');

  await assert.rejects(async () => {
    await kycController.submitKyc({ documentType: 'INVALID_CARD', documentNumber: '12345' }, req);
  }, (err) => {
    assert.equal(err.statusCode, 400);
    assert.ok(err.message.includes('VALIDATION_ERROR'));
    return true;
  });
});

test('Real PostgreSQL: 5. UNVERIFIED single transaction limit ($500.00) strictly enforced with zero financial effect', async () => {
  // Deposit $2,000.00 so user has sufficient balance
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_single_limit', 200000);

  const walletRes = await pool.query('SELECT id FROM wallets WHERE user_id = $1;', [userId]);
  const walletId = walletRes.rows[0].id;
  const initialBalanceRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [walletId, 'USD']);
  const initialBalance = initialBalanceRes.rows[0].amount_cents;

  // Attempt transfer of $500.01 (50,001 cents) -> exceeds $500.00 limit for UNVERIFIED
  await assert.rejects(async () => {
    await transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 50001,
      pin
    }, makeReq(req, `idem_kyc_single_${Date.now()}`));
  }, (err) => {
    assert.equal(err.statusCode, 422);
    assert.ok(err.message.includes('KYC_LIMIT_EXCEEDED'));
    assert.ok(err.message.includes('exceeds the maximum single transaction limit of 500.00 USD'));
    return true;
  });

  // Verify ZERO financial mutation (wallet balance unchanged, zero ledger journal entries)
  const afterBalanceRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [walletId, 'USD']);
  assert.equal(afterBalanceRes.rows[0].amount_cents, initialBalance);

  const transferCount = await pool.query('SELECT COUNT(*) FROM transfers WHERE user_id = $1;', [userId]);
  assert.equal(transferCount.rows[0].count, '0');
});

test('Real PostgreSQL: 6. UNVERIFIED transfer within limit succeeds and updates usage accurately', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_allowed_transfer', 200000);

  // Transfer $300.00 (30,000 cents) -> well within $500 single and $1,000 daily
  const result = await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 30000,
    pin
  }, makeReq(req, `idem_kyc_allowed_${Date.now()}`));

  assert.equal(result.success, true);
  assert.equal(result.transfer.status, 'COMPLETED');

  // Query KYC status endpoint to verify rolling 24h usage reflects $300.00
  const statusRes = await kycController.getStatus(req);
  assert.equal(statusRes.limits.USD.currentDailyUsageCents, '30000');
  assert.equal(statusRes.limits.USD.remainingDailyCents, '70000'); // $1,000 - $300 = $700 remaining
  assert.equal(statusRes.limits.USD.formattedRemainingDaily, '700.00');
});

test('Real PostgreSQL: 7. UNVERIFIED daily limit ($1,000.00) prevents cumulative limit breach', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_daily_limit', 300000);

  // 1. First transfer: $400.00
  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 40000,
    pin
  }, makeReq(req, `idem_daily_1_${Date.now()}`));

  // 2. Second transfer: $400.00 (Cumulative: $800.00)
  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 40000,
    pin
  }, makeReq(req, `idem_daily_2_${Date.now()}`));

  const statusAfterTwo = await kycController.getStatus(req);
  assert.equal(statusAfterTwo.limits.USD.currentDailyUsageCents, '80000');
  assert.equal(statusAfterTwo.limits.USD.remainingDailyCents, '20000'); // $200.00 remaining

  // 3. Third transfer: $300.00 -> $800.00 + $300.00 = $1,100.00 > $1,000.00 daily limit!
  await assert.rejects(async () => {
    await transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 30000,
      pin
    }, makeReq(req, `idem_daily_3_${Date.now()}`));
  }, (err) => {
    assert.equal(err.statusCode, 422);
    assert.ok(err.message.includes('KYC_LIMIT_EXCEEDED'));
    assert.ok(err.message.includes('would exceed your 24-hour daily limit of 1000.00 USD'));
    return true;
  });

  // Verify only 2 transfers exist in database
  const countRes = await pool.query('SELECT COUNT(*) FROM transfers WHERE user_id = $1 AND status = \'COMPLETED\';', [userId]);
  assert.equal(countRes.rows[0].count, '2');
});

test('Real PostgreSQL: 8. KYC Upgrade to VERIFIED unlocks higher transaction limits', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_upgrade_test', 500000);

  // Initially UNVERIFIED: $1,500.00 transfer fails single transaction limit ($500.00)
  await assert.rejects(async () => {
    await transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 150000,
      pin
    }, makeReq(req, `idem_upg_fail_${Date.now()}`));
  }, (err) => {
    assert.equal(err.statusCode, 422);
    assert.ok(err.message.includes('KYC_LIMIT_EXCEEDED'));
    return true;
  });

  // User submits KYC documents
  await kycController.submitKyc({
    documentType: 'PASSPORT',
    documentNumber: 'P556677889'
  }, req);

  // Now as VERIFIED: $1,500.00 transfer succeeds! (VERIFIED limit is $5,000 per tx, $10,000 daily)
  const result = await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 150000,
    pin
  }, makeReq(req, `idem_upg_succ_${Date.now()}`));

  assert.equal(result.success, true);
  assert.equal(result.transfer.amount_cents, 150000);

  const statusRes = await kycController.getStatus(req);
  assert.equal(statusRes.tier, 'VERIFIED');
  assert.equal(statusRes.limits.USD.currentDailyUsageCents, '150000');
  assert.equal(statusRes.limits.USD.remainingDailyCents, '850000'); // $10,000 - $1,500 = $8,500
});

test('Real PostgreSQL: 9. CONCURRENCY: Simultaneous transfers cannot race past daily limit (Double-Spend Limit Bypass Test)', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_race_test', 300000);

  // Initial $300 transfer
  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 30000,
    pin
  }, makeReq(req, `idem_race_init_${Date.now()}`));

  // Now trigger TWO concurrent $450 transfers with different idempotency keys
  const key1 = `race_key_1_${Date.now()}`;
  const key2 = `race_key_2_${Date.now()}`;

  const [res1, res2] = await Promise.allSettled([
    transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 45000,
      pin
    }, makeReq(req, key1)),
    transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 45000,
      pin
    }, makeReq(req, key2))
  ]);

  const fulfilled = [res1, res2].filter(r => r.status === 'fulfilled');
  const rejected = [res1, res2].filter(r => r.status === 'rejected');

  assert.equal(fulfilled.length, 1, 'Exactly one concurrent transfer must succeed');
  assert.equal(rejected.length, 1, 'Exactly one concurrent transfer must fail due to limit violation');

  // Verify the rejected one failed with KYC_LIMIT_EXCEEDED
  const errorReason = rejected[0].reason;
  assert.equal(errorReason.statusCode, 422);
  assert.ok(errorReason.message.includes('KYC_LIMIT_EXCEEDED'));

  // Verify exactly 2 transfers in total exist (the $300 initial + exactly one $450)
  const completedRes = await pool.query(
    `SELECT source_amount_cents FROM transfers WHERE user_id = $1 AND status = 'COMPLETED' ORDER BY created_at ASC;`,
    [userId]
  );
  assert.equal(completedRes.rows.length, 2);
  assert.equal(completedRes.rows[0].source_amount_cents, '30000');
  assert.equal(completedRes.rows[1].source_amount_cents, '45000');

  // Verify final daily usage is exactly $750.00 (75,000 cents)
  const statusRes = await kycController.getStatus(req);
  assert.equal(statusRes.limits.USD.currentDailyUsageCents, '75000');
  assert.equal(statusRes.limits.USD.remainingDailyCents, '25000'); // $250.00 remaining
});

test('Real PostgreSQL: 10. Idempotency replay does NOT increment KYC limit usage', async () => {
  const { beneficiaryId, pin, req } = await setupTestUser('kyc_idem_test', 200000);
  const key = `idem_replay_test_${Date.now()}`;

  // First execution
  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 25000, // $250.00
    pin
  }, makeReq(req, key));

  const status1 = await kycController.getStatus(req);
  assert.equal(status1.limits.USD.currentDailyUsageCents, '25000');

  // Replay request with same key
  const replayRes = await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 25000,
    pin
  }, makeReq(req, key));

  assert.equal(replayRes.success, true);

  // KYC usage MUST remain 25,000 cents (not doubled to 50,000)
  const status2 = await kycController.getStatus(req);
  assert.equal(status2.limits.USD.currentDailyUsageCents, '25000');
});

test('Real PostgreSQL: 11. Currency Exchange respects KYC transaction limits', async () => {
  const { userId, req } = await setupTestUser('kyc_exchange_test', 200000);

  // Quote for $600.00 USD -> EUR
  // Since user is UNVERIFIED, single-tx limit is $500.00
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 60000
  }, req);

  // Executing the quote must be rejected by KYC limit check
  await assert.rejects(async () => {
    await exchangeController.executeExchange({ quoteId: quote.quoteId }, makeReq(req, `ex_idem_${Date.now()}`));
  }, (err) => {
    assert.equal(err.statusCode, 422);
    assert.ok(err.message.includes('KYC_LIMIT_EXCEEDED'));
    return true;
  });

  // Verify wallet balance remained untouched ($2,000.00)
  const walletRes = await pool.query('SELECT id FROM wallets WHERE user_id = $1;', [userId]);
  const balRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [walletRes.rows[0].id, 'USD']);
  assert.equal(balRes.rows[0].amount_cents, '200000');
});

test('Real PostgreSQL: 12. Exact Daily Limit Boundary: UNVERIFIED user executes transactions totaling exactly $1,000.00', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_exact_daily', 200000);

  // Transfer 1: $500.00 (50,000 cents) -> exactly matches per-tx limit
  const res1 = await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 50000,
    pin
  }, makeReq(req, `exact_daily_1_${Date.now()}`));
  assert.equal(res1.success, true);

  // Transfer 2: $500.00 (50,000 cents) -> 50,000 + 50,000 = 100,000 cents (exactly $1,000.00 daily limit)
  const res2 = await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 50000,
    pin
  }, makeReq(req, `exact_daily_2_${Date.now()}`));
  assert.equal(res2.success, true);

  // Verify usage is exactly 100,000 cents and remaining daily quota is exactly 0
  const status = await kycController.getStatus(req);
  assert.equal(status.limits.USD.currentDailyUsageCents, '100000');
  assert.equal(status.limits.USD.remainingDailyCents, '0');
});

test('Real PostgreSQL: 13. Exceeding Daily Limit by 1 minor unit (1 cent) is strictly rejected with 422', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_exceed_daily', 200000);

  // Transfer 1: $500.00 (50,000 cents)
  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 50000,
    pin
  }, makeReq(req, `exceed_daily_1_${Date.now()}`));

  // Transfer 2: $499.99 (49,999 cents) -> total = 99,999 cents ($999.99). Remaining is exactly 1 cent.
  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 49999,
    pin
  }, makeReq(req, `exceed_daily_2_${Date.now()}`));

  const status1 = await kycController.getStatus(req);
  assert.equal(status1.limits.USD.currentDailyUsageCents, '99999');
  assert.equal(status1.limits.USD.remainingDailyCents, '1');

  // Attempt transfer of 2 cents ($0.02) -> 99,999 + 2 = 100,001 cents > 100,000 cents limit by 1 cent!
  await assert.rejects(async () => {
    await transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 2,
      pin
    }, makeReq(req, `exceed_daily_3_${Date.now()}`));
  }, (err) => {
    assert.equal(err.statusCode, 422);
    assert.equal(err.code, 'KYC_LIMIT_EXCEEDED');
    assert.equal(err.details.limitType, 'DAILY');
    assert.equal(err.details.remainingCents, '1');
    assert.equal(err.details.requestedCents, '2');
    return true;
  });

  // Verify only 2 transfers completed in DB and user balance was debited for only the 2 completed
  const countRes = await pool.query('SELECT COUNT(*) FROM transfers WHERE user_id = $1 AND status = \'COMPLETED\';', [userId]);
  assert.equal(countRes.rows[0].count, '2');
});

test('Real PostgreSQL: 14. Exact Monthly Limit Boundary & 1 Minor Unit Excess on VERIFIED Tier', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_monthly_boundary', 6000000);

  // Upgrade user to VERIFIED (monthly limit = $50,000.00 / 5,000,000 cents)
  await pool.query('UPDATE users SET kyc_status = \'VERIFIED\' WHERE id = $1;', [userId]);

  // Insert historical completed transfers in earlier days of the current UTC calendar month
  // e.g. 9 transfers of $5,000.00 each = $45,000.00 (4,500,000 cents)
  for (let i = 0; i < 9; i++) {
    await pool.query(`
      INSERT INTO transfers (
        id, user_id, beneficiary_id, source_currency, target_currency,
        source_amount_cents, fee_cents, target_amount_cents, exchange_rate,
        status, reference, created_at, updated_at
      ) VALUES (
        gen_random_uuid(), $1, $2, 'USD', 'USD',
        500000, 50, 500000, 1.0,
        'COMPLETED', $3, NOW() AT TIME ZONE 'UTC' - INTERVAL '2 days', NOW() AT TIME ZONE 'UTC' - INTERVAL '2 days'
      );
    `, [userId, beneficiaryId, `hist_transfer_${i}_${Date.now()}`]);
  }

  // Monthly usage before today's tx is 4,500,000 cents ($45,000.00). Remaining monthly is $5,000.00 (500,000 cents).
  const preStatus = await kycController.getStatus(req);
  assert.equal(preStatus.limits.USD.currentMonthlyUsageCents, '4500000');
  assert.equal(preStatus.limits.USD.remainingMonthlyCents, '500000');

  // Execute transfer of exactly $5,000.00 (500,000 cents) -> exactly reaches $50,000.00 monthly limit
  const exactRes = await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 500000,
    pin
  }, makeReq(req, `exact_monthly_${Date.now()}`));
  assert.equal(exactRes.success, true);

  // Verify monthly usage is exactly 5,000,000 cents and remaining monthly quota is 0
  const postStatus = await kycController.getStatus(req);
  assert.equal(postStatus.limits.USD.currentMonthlyUsageCents, '5000000');
  assert.equal(postStatus.limits.USD.remainingMonthlyCents, '0');

  // Attempt transfer of $0.01 (1 cent) excess -> must fail with 422 KYC_LIMIT_EXCEEDED
  await assert.rejects(async () => {
    await transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 1,
      pin
    }, makeReq(req, `excess_monthly_${Date.now()}`));
  }, (err) => {
    assert.equal(err.statusCode, 422);
    assert.equal(err.code, 'KYC_LIMIT_EXCEEDED');
    assert.equal(err.details.limitType, 'MONTHLY');
    assert.equal(err.details.remainingCents, '0');
    return true;
  });
});

test('Real PostgreSQL: 15. Calendar Month Boundary: Last second of previous month does NOT consume current month quota (Explicit Server UTC)', async () => {
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_calendar_boundary', 200000);

  // Insert a transfer timestamped at the final second of the previous calendar month
  // DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC') - INTERVAL '1 second'
  await pool.query(`
    INSERT INTO transfers (
      id, user_id, beneficiary_id, source_currency, target_currency,
      source_amount_cents, fee_cents, target_amount_cents, exchange_rate,
      status, reference, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), $1, $2, 'USD', 'USD',
      50000, 50, 50000, 1.0,
      'COMPLETED', 'prev_month_transfer',
      DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC') - INTERVAL '1 second',
      DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC') - INTERVAL '1 second'
    );
  `, [userId, beneficiaryId]);

  // Insert an exchange quote timestamped at the final second of previous month
  await pool.query(`
    INSERT INTO exchange_quotes (
      id, user_id, from_currency, to_currency, source_amount_cents,
      exchange_rate, fee_cents, target_amount_cents, expires_at, used, created_at
    ) VALUES (
      gen_random_uuid(), $1, 'USD', 'EUR', 40000,
      0.92, 50, 36800, NOW() + INTERVAL '1 hour', true,
      DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC') - INTERVAL '1 second'
    );
  `, [userId]);

  // Check current month usage: must be exactly 0 cents because previous month activity is excluded
  const statusBefore = await kycController.getStatus(req);
  assert.equal(statusBefore.limits.USD.currentDailyUsageCents, '0');
  assert.equal(statusBefore.limits.USD.currentMonthlyUsageCents, '0');
  assert.equal(statusBefore.limits.USD.remainingDailyCents, '100000');
  assert.equal(statusBefore.limits.USD.remainingMonthlyCents, '500000');

  // First transfer of current month: $400.00 (40,000 cents) succeeds cleanly
  const res = await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 40000,
    pin
  }, makeReq(req, `first_tx_current_month_${Date.now()}`));
  assert.equal(res.success, true);

  // Status now shows only the current month's transfer
  const statusAfter = await kycController.getStatus(req);
  assert.equal(statusAfter.limits.USD.currentDailyUsageCents, '40000');
  assert.equal(statusAfter.limits.USD.currentMonthlyUsageCents, '40000');
});

test('Real PostgreSQL: 16. CROSS-OPERATION CONCURRENCY: Simultaneous Transfer, Exchange, and Deposit race condition is safely serialized without deadlocks', async () => {
  // UNVERIFIED user (daily limit $1,000.00 / 100,000 cents, single tx limit $500.00 / 50,000 cents)
  const { userId, beneficiaryId, pin, req } = await setupTestUser('kyc_mixed_race', 200000);

  // Establish existing usage: Transfer 1 of $400.00 + Transfer 2 of $300.00 = $700.00 (70,000 cents)
  // Remaining daily limit is exactly $300.00 (30,000 cents)
  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 40000,
    pin
  }, makeReq(req, `mixed_race_pre1_${Date.now()}`));

  await transferController.transfer({
    beneficiary_id: beneficiaryId,
    currency: 'USD',
    amount_cents: 30000,
    pin
  }, makeReq(req, `mixed_race_pre2_${Date.now()}`));

  const statusPre = await kycController.getStatus(req);
  assert.equal(statusPre.limits.USD.currentDailyUsageCents, '70000');
  assert.equal(statusPre.limits.USD.remainingDailyCents, '30000'); // $300.00 remaining

  // Create an exchange quote for $200.00 (20,000 cents)
  const quote = await exchangeController.createQuote({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 20000
  }, req);

  // Concurrently dispatch:
  // 1. Outbound Transfer of $200.00 (20,000 cents)
  // 2. Outbound Currency Exchange of $200.00 (20,000 cents)
  // 3. Inbound Wallet Deposit of $500.00 (50,000 cents)
  // Since remaining limit is $300.00:
  // - Either Transfer or Exchange will succeed (consuming $200.00 -> total usage $900.00).
  // - The other outbound operation will attempt $200.00 on remaining $100.00 and MUST be rejected with 422 KYC_LIMIT_EXCEEDED.
  // - The Inbound Deposit of $500.00 MUST succeed without deadlocking or consuming outbound quota.

  const [transferResult, exchangeResult, depositResult] = await Promise.allSettled([
    transferController.transfer({
      beneficiary_id: beneficiaryId,
      currency: 'USD',
      amount_cents: 20000,
      pin
    }, makeReq(req, `mixed_race_tx_${Date.now()}`)),

    exchangeController.executeExchange(
      { quoteId: quote.quoteId },
      makeReq(req, `mixed_race_ex_${Date.now()}`)
    ),

    walletService.deposit(
      userId,
      { currency: 'USD', amountCents: 50000 },
      `mixed_race_dep_${Date.now()}`
    )
  ]);

  // Deposit MUST succeed
  assert.equal(depositResult.status, 'fulfilled', `Deposit failed: ${depositResult.reason?.message}`);
  assert.equal(depositResult.value.success, true);

  // Exactly one outbound operation succeeded, and one was rejected with 422 KYC_LIMIT_EXCEEDED
  const outboundResults = [transferResult, exchangeResult];
  const fulfilledCount = outboundResults.filter(r => r.status === 'fulfilled').length;
  const rejectedCount = outboundResults.filter(r => r.status === 'rejected').length;

  assert.equal(fulfilledCount, 1, `Expected exactly 1 outbound operation to succeed, got ${fulfilledCount}`);
  assert.equal(rejectedCount, 1, `Expected exactly 1 outbound operation to be rejected, got ${rejectedCount}`);

  const rejectedOp = outboundResults.find(r => r.status === 'rejected');
  assert.equal(rejectedOp.reason.statusCode, 422);
  assert.ok(rejectedOp.reason.message.includes('KYC_LIMIT_EXCEEDED'));

  // Final verified daily usage must be exactly $900.00 (90,000 cents) <= $1,000.00
  const finalStatus = await kycController.getStatus(req);
  assert.equal(finalStatus.limits.USD.currentDailyUsageCents, '90000');
  assert.equal(finalStatus.limits.USD.remainingDailyCents, '10000'); // $100.00 remaining
});

test('Real PostgreSQL: 9. KYC Submission and Rejection generate in-app notifications', async () => {
  const ts = Date.now();
  const regUser = await authService.register({
    fullName: 'Donna Noble',
    email: `donna_${ts}@finflow.local`,
    password: 'Password123!',
    pin: '9876'
  });
  const userId = regUser.user.id;
  const userReq = { user: { sub: userId }, headers: {} };

  // 1. Submit KYC -> should be VERIFIED and create notification
  const submitRes = await kycController.submitKyc(
    {
      documentType: 'PASSPORT',
      documentNumber: 'A12345678'
    },
    userReq
  );
  assert.equal(submitRes.status, 'VERIFIED');

  const notifRes = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 AND title = 'KYC Verification Approved';`,
    [userId]
  );
  assert.equal(notifRes.rows.length, 1, 'KYC Verification Approved notification must be created');

  // 2. Admin reject status -> creates KYC Verification Rejected notification
  await kycService.adminUpdateStatus(userId, 'REJECTED', 'Document scan was blurry');
  await kycService.adminUpdateStatus(userId, 'REJECTED', 'Document scan was blurry');

  const rejectNotifRes = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 AND title = 'KYC Verification Rejected';`,
    [userId]
  );
  assert.equal(rejectNotifRes.rows.length, 1, 'KYC Verification Rejected notification must be created');
  assert.equal(rejectNotifRes.rows[0].message.includes('blurry'), false);
  assert.deepEqual(rejectNotifRes.rows[0].metadata, { kycStatus: 'REJECTED' });
});
