/**
 * FinFlow Phase 2 - Milestone 2: Unified Transactions Integration Test Suite
 *
 * Verifies:
 * - GET /api/transactions (paginated, sorted, filtered, unified deposits/exchanges/transfers)
 * - GET /api/transactions/:id (single detail, type-specific metadata, strict IDOR ownership enforcement)
 * - Outbound and Inbound peer transfer tracking
 * - Decimal minor-unit safety and pagination boundaries
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import crypto from 'node:crypto';
import { AuthService } from '../src/auth/services/auth.service.js';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { WalletService } from '../src/wallet/services/wallet.service.js';
import { ExchangeService } from '../src/exchange/services/exchange.service.js';
import { MockFxProvider } from '../src/exchange/services/mock-fx-provider.js';
import { TransferService } from '../src/transfer/services/transfer.service.js';
import { BeneficiaryService } from '../src/beneficiary/services/beneficiary.service.js';
import { KycLimitService } from '../src/kyc/services/kyc-limit.service.js';
import { PostgresLedgerService } from '../src/ledger/postgres-ledger.service.js';
import { StructuredLogger } from '../src/common/logger/structured-logger.service.js';
import { TransactionsService } from '../src/transactions/services/transactions.service.js';
import { TransactionsController } from '../src/transactions/controllers/transactions.controller.js';

const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'mac',
  database: process.env.PGDATABASE || 'finflow_test_db'
});

const passwordService = new PasswordService();
const tokenService = new TokenService();
const rateLimiterService = new RateLimiterService();
const authService = new AuthService(pool, passwordService, tokenService, rateLimiterService);
const ledgerService = new PostgresLedgerService(pool);
const kycLimitService = new KycLimitService(pool);
const fxProvider = new MockFxProvider();
const walletService = new WalletService(pool, ledgerService);
const exchangeService = new ExchangeService(pool, fxProvider, ledgerService, kycLimitService);
const beneficiaryService = new BeneficiaryService(pool);
const structuredLogger = new StructuredLogger();
const transferService = new TransferService(
  pool,
  ledgerService,
  passwordService,
  structuredLogger,
  kycLimitService
);
const transactionsService = new TransactionsService(pool);
const transactionsController = new TransactionsController(transactionsService);

test.after(() => pool.end());

test('Unified Transactions: 1. Unauthenticated request throws 401 Unauthorized', async () => {
  await assert.rejects(
    async () => {
      await transactionsController.list({ user: null });
    },
    (err: any) => err.statusCode === 401
  );

  await assert.rejects(
    async () => {
      await transactionsController.getById('non-existent-id', { user: null });
    },
    (err: any) => err.statusCode === 401
  );
});

test('Unified Transactions: 2. End-to-end lifecycle (Deposit, Exchange, Transfer Out, Peer Transfer In)', async () => {
  // Setup User Alice
  const ts = Date.now();
  const aliceEmail = `alice_tx_${ts}@finflow.local`;
  const aliceRes = await authService.register({
    fullName: 'Alice Walker',
    email: aliceEmail,
    password: 'StrongPassword123!',
    pin: '1234'
  });
  const aliceId = aliceRes.user.id;
  const aliceReq = { user: { sub: aliceId } };

  // Setup User Bob
  const bobEmail = `bob_tx_${ts}@finflow.local`;
  const bobRes = await authService.register({
    fullName: 'Bob Smith',
    email: bobEmail,
    password: 'StrongPassword123!',
    pin: '5678'
  });
  const bobId = bobRes.user.id;
  const bobReq = { user: { sub: bobId } };

  // 1. Initial transactions list is empty
  const initialAlice = await transactionsController.list(aliceReq);
  assert.equal(initialAlice.transactions.length, 0);
  assert.equal(initialAlice.pagination.total, 0);

  // 2. Alice performs Deposit: $500.00 USD (50,000 cents)
  await walletService.deposit(
    aliceId,
    { currency: 'USD', amountCents: 50000 },
    `dep_key_${ts}_1`
  );

  const afterDeposit = await transactionsController.list(aliceReq);
  assert.equal(afterDeposit.transactions.length, 1);
  assert.equal(afterDeposit.pagination.total, 1);
  const depTx = afterDeposit.transactions[0];
  assert.equal(depTx.type, 'DEPOSIT');
  assert.equal(depTx.direction, 'INCOMING');
  assert.equal(depTx.currency, 'USD');
  assert.equal(depTx.amountCents, '50000');
  assert.equal(depTx.formatted, '500.00');
  assert.equal(depTx.feeCents, '0');
  assert.equal(depTx.status, 'COMPLETED');

  // Verify single detail for deposit
  const depDetail = await transactionsController.getById(depTx.id, aliceReq);
  assert.equal(depDetail.id, depTx.id);
  assert.equal(depDetail.type, 'DEPOSIT');
  assert.equal(depDetail.amountCents, '50000');

  // 3. Alice converts $100.00 USD to EUR
  const quote = await exchangeService.createQuote(aliceId, {
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 10000
  });
  await exchangeService.executeExchange(aliceId, { quoteId: quote.quoteId }, `ex_key_${ts}`);

  const afterExchange = await transactionsController.list(aliceReq);
  assert.equal(afterExchange.transactions.length, 2);
  assert.equal(afterExchange.pagination.total, 2);
  // Newest first -> Exchange is at index 0
  const exTx = afterExchange.transactions[0];
  assert.equal(exTx.type, 'EXCHANGE');
  assert.equal(exTx.direction, 'OUTGOING');
  assert.equal(exTx.currency, 'USD');
  assert.equal(exTx.amountCents, '10000');
  assert.equal(exTx.formatted, '100.00');
  assert.ok(exTx.metadata);
  assert.equal(exTx.metadata.fromCurrency, 'USD');
  assert.equal(exTx.metadata.toCurrency, 'EUR');

  // Verify single detail for exchange
  const exDetail = await transactionsController.getById(exTx.id, aliceReq);
  assert.equal(exDetail.id, exTx.id);
  assert.equal(exDetail.type, 'EXCHANGE');

  // Currency Filter Invariant: Exchange must be returned when filtering by source (USD) OR target (EUR)
  const usdFiltered = await transactionsController.list(aliceReq, { currency: 'USD' });
  assert.ok(usdFiltered.transactions.some((t) => t.id === exTx.id), 'Filter by USD must match exchange');

  const eurFiltered = await transactionsController.list(aliceReq, { currency: 'EUR' });
  assert.ok(eurFiltered.transactions.some((t) => t.id === exTx.id), 'Filter by EUR must match exchange');

  // Verify notifications were created for Deposit and Exchange
  const aliceNotifsAfterExchange = await pool.query(
    `SELECT title, type FROM notifications WHERE user_id = $1;`,
    [aliceId]
  );
  assert.ok(aliceNotifsAfterExchange.rows.some((r: any) => r.title === 'Deposit Credited'), 'Deposit notification created');
  assert.ok(aliceNotifsAfterExchange.rows.some((r: any) => r.title === 'Currency Exchange Completed'), 'Exchange notification created');

  // 4. Alice transfers $50.00 USD to Bob (Internal Peer)
  const { beneficiary: bobBeneficiary } = await beneficiaryService.createBeneficiary(aliceId, {
    name: 'Bob Smith',
    type: 'INTERNAL',
    accountIdentifier: bobEmail,
    country: 'USA',
    currency: 'USD'
  });

  const transferRes = await transferService.executeTransfer(
    aliceId,
    {
      beneficiaryId: bobBeneficiary.id,
      currency: 'USD',
      amountCents: 5000,
      pin: '1234',
      reference: 'Lunch Split'
    },
    `tr_key_${ts}`
  );

  // Check Alice's transactions: now 3 (Transfer, Exchange, Deposit)
  const aliceAfterTransfer = await transactionsController.list(aliceReq);
  assert.equal(aliceAfterTransfer.transactions.length, 3);
  assert.equal(aliceAfterTransfer.pagination.total, 3);
  const outTx = aliceAfterTransfer.transactions[0];
  assert.equal(outTx.type, 'TRANSFER');
  assert.equal(outTx.direction, 'OUTGOING');
  assert.equal(outTx.amountCents, '5000');
  assert.equal(outTx.formatted, '50.00');
  assert.equal(outTx.feeCents, '50');
  assert.equal(outTx.formattedFee, '0.50');
  assert.equal(outTx.reference, 'Lunch Split');
  assert.equal(outTx.metadata?.counterpartyName, 'Bob Smith');

  const auditEvents = await pool.query(`SELECT action FROM audit_logs WHERE user_id = $1;`, [aliceId]);
  const recordedActions = new Set(auditEvents.rows.map(({ action }) => action));
  for (const action of ['USER_REGISTERED', 'EXCHANGE_CREATED', 'EXCHANGE_COMPLETED', 'BENEFICIARY_CREATED', 'TRANSFER_CREATED', 'TRANSFER_COMPLETED']) {
    assert.ok(recordedActions.has(action), `Expected audit action ${action}`);
  }

  // Check Bob's transactions: Bob has 1 INCOMING TRANSFER from Alice!
  const bobTransactions = await transactionsController.list(bobReq);
  assert.equal(bobTransactions.transactions.length, 1);
  assert.equal(bobTransactions.pagination.total, 1);
  const inTx = bobTransactions.transactions[0];
  assert.equal(inTx.type, 'TRANSFER');
  assert.equal(inTx.direction, 'INCOMING');
  assert.equal(inTx.currency, 'USD');
  assert.equal(inTx.amountCents, '5000');
  assert.equal(inTx.formatted, '50.00');
  assert.equal(inTx.feeCents, '0');
  assert.equal(inTx.metadata?.counterpartyName, 'Alice Walker');

  // 5. IDOR Ownership Enforcement:
  // Bob CANNOT view Alice's exchange transaction
  await assert.rejects(
    async () => {
      await transactionsController.getById(exTx.id, bobReq);
    },
    (err: any) => err.statusCode === 404
  );

  // Bob CANNOT view Alice's deposit transaction
  await assert.rejects(
    async () => {
      await transactionsController.getById(depTx.id, bobReq);
    },
    (err: any) => err.statusCode === 404
  );

  // 6. Filtering Tests
  // Type filter: DEPOSIT
  const depositsOnly = await transactionsController.list(aliceReq, 'DEPOSIT');
  assert.equal(depositsOnly.transactions.length, 1);
  assert.equal(depositsOnly.transactions[0].type, 'DEPOSIT');

  // Type filter: EXCHANGE
  const exchangesOnly = await transactionsController.list(aliceReq, 'EXCHANGE');
  assert.equal(exchangesOnly.transactions.length, 1);
  assert.equal(exchangesOnly.transactions[0].type, 'EXCHANGE');

  // Type filter: TRANSFER
  const transfersOnly = await transactionsController.list(aliceReq, 'TRANSFER');
  assert.equal(transfersOnly.transactions.length, 1);
  assert.equal(transfersOnly.transactions[0].type, 'TRANSFER');

  // Currency filter: USD
  const usdOnly = await transactionsController.list(aliceReq, undefined, undefined, 'USD');
  assert.equal(usdOnly.transactions.length, 3);

  // Currency filter: EUR (matches the exchange where Alice acquired EUR)
  const eurOnly = await transactionsController.list(aliceReq, undefined, undefined, 'EUR');
  assert.equal(eurOnly.transactions.length, 1);
  assert.equal(eurOnly.transactions[0].type, 'EXCHANGE');

  // Currency filter: EGP (no EGP operations performed)
  const egpOnly = await transactionsController.list(aliceReq, undefined, undefined, 'EGP');
  assert.equal(egpOnly.transactions.length, 0);

  // Status filter: COMPLETED
  const completedOnly = await transactionsController.list(aliceReq, undefined, undefined, undefined, 'COMPLETED');
  assert.equal(completedOnly.transactions.length, 3);

  const filteredTransfer = await transactionsController.list(aliceReq, {
    type: 'TRANSFER', currency: 'USD', status: 'COMPLETED', limit: '1'
  });
  assert.deepEqual(filteredTransfer.transactions.map((transaction) => transaction.id), [outTx.id]);
  assert.equal(filteredTransfer.pagination.total, 1);
  const failedOnly = await transactionsController.list(aliceReq, { status: 'FAILED' });
  assert.deepEqual(failedOnly.transactions, []);

  // 7. Pagination Tests
  const page1 = await transactionsController.list(
    aliceReq,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    '2', // limit = 2
    '0'  // offset = 0
  );
  assert.equal(page1.transactions.length, 2);
  assert.equal(page1.pagination.total, 3);
  assert.equal(page1.pagination.hasMore, true);

  const page2 = await transactionsController.list(
    aliceReq,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    '2', // limit = 2
    '2'  // offset = 2
  );
  assert.equal(page2.transactions.length, 1);
  assert.equal(page2.pagination.total, 3);
  assert.equal(page2.pagination.hasMore, false);

  // Check that page 1 and page 2 items are disjoint (no duplicate records)
  const page1Ids = page1.transactions.map((t) => t.id);
  const page2Ids = page2.transactions.map((t) => t.id);
  for (const id of page2Ids) {
    assert.equal(page1Ids.includes(id), false, 'Pagination must have zero duplicate items across pages');
  }

  // Historical failed attempts can have identical timestamps and no ledger postings.
  const olderAttemptIds = [crypto.randomUUID(), crypto.randomUUID()].sort().reverse();
  await pool.query(
    `INSERT INTO transfers (id, user_id, beneficiary_id, source_currency, target_currency,
                            source_amount_cents, fee_cents, target_amount_cents, exchange_rate, status, created_at)
     SELECT attempt_id, $2, $3, 'USD', 'USD', 100, 50, 100, 1, 'FAILED', NOW() - INTERVAL '1 day'
     FROM unnest($1::uuid[]) AS attempts(attempt_id);`,
    [olderAttemptIds, aliceId, bobBeneficiary.id]
  );
  for (const [offset, id] of olderAttemptIds.entries()) {
    const failedPage = await transactionsController.list(aliceReq, {
      type: 'TRANSFER', currency: 'USD', status: 'FAILED', limit: '1', offset: String(offset)
    });
    assert.deepEqual(failedPage.transactions.map((transaction) => transaction.id), [id]);
    assert.equal(failedPage.pagination.total, 2);
  }
  const recipientFailed = await transactionsController.list(bobReq, { status: 'FAILED' });
  assert.deepEqual(recipientFailed.transactions, []);
});
