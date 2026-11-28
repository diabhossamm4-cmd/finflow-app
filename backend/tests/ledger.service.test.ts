import test from 'node:test';
import assert from 'node:assert/strict';
import { LedgerService } from '../src/ledger/ledger.service.js';
import { IdempotencyService } from '../src/ledger/idempotency.service.js';
import { StructuredLogger } from '../src/common/logger/structured-logger.service.js';
import { ConfigService } from '../src/config/config.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

let ledgerService;
let idempotencyService;
const userId = 'usr_test_999';

test.before(async () => {
  const logger = new StructuredLogger();
  const config = new ConfigService();
  const prisma = new PrismaService(logger);
  await prisma.onModuleInit();

  idempotencyService = new IdempotencyService(logger, config);
  ledgerService = new LedgerService(logger, prisma, idempotencyService);

  // Set up standard Chart of Accounts
  await ledgerService.createAccount({
    code: 'ASSET:BANK:USD',
    name: 'JPMorgan Chase USD Settlement',
    type: 'ASSET',
    currency: 'USD',
    allowNegative: true
  });

  await ledgerService.createAccount({
    code: `LIABILITY:USER:${userId}:USD`,
    name: 'Customer USD Wallet',
    type: 'LIABILITY',
    currency: 'USD',
    allowNegative: false
  });

  await ledgerService.createAccount({
    code: 'REVENUE:FEE:USD',
    name: 'Transfer Fee Revenue USD',
    type: 'REVENUE',
    currency: 'USD',
    allowNegative: false
  });

  await ledgerService.createAccount({
    code: 'CLEARING:FX:USD',
    name: 'FX Clearing USD',
    type: 'CLEARING',
    currency: 'USD',
    allowNegative: true
  });

  await ledgerService.createAccount({
    code: 'CLEARING:FX:EUR',
    name: 'FX Clearing EUR',
    type: 'CLEARING',
    currency: 'EUR',
    allowNegative: true
  });

  await ledgerService.createAccount({
    code: `LIABILITY:USER:${userId}:EUR`,
    name: 'Customer EUR Wallet',
    type: 'LIABILITY',
    currency: 'EUR',
    allowNegative: false
  });
});

test('LedgerService: Deposit 100 USD balances perfectly and updates customer liability', async () => {
  const result = await ledgerService.recordJournalEntry({
    transactionRef: 'tx_dep_100',
    type: 'DEPOSIT',
    description: 'Initial deposit',
    postings: [
      { accountCode: 'ASSET:BANK:USD', direction: 'DEBIT', amountCents: 10000n, currency: 'USD' },
      { accountCode: `LIABILITY:USER:${userId}:USD`, direction: 'CREDIT', amountCents: 10000n, currency: 'USD' }
    ]
  });

  assert.equal(result.transactionRef, 'tx_dep_100');
  assert.equal(result.postingsCount, 2);

  const userAcct = await ledgerService.getAccount(`LIABILITY:USER:${userId}:USD`);
  assert.equal(userAcct.currentBalanceCents, '10000'); // 100.00 USD
});

test('LedgerService: Reject Unbalanced Journal Entry (Single-entry attempt)', async () => {
  await assert.rejects(async () => {
    await ledgerService.recordJournalEntry({
      transactionRef: 'tx_unbalanced_fraud',
      type: 'DEPOSIT',
      description: 'Single-sided money creation',
      postings: [
        { accountCode: `LIABILITY:USER:${userId}:USD`, direction: 'CREDIT', amountCents: 50000n, currency: 'USD' }
      ]
    });
  }, /UnprocessableEntityException|LedgerValidationError/);
});

test('LedgerService: Reject Overdraft on customer account when balance is insufficient', async () => {
  // User has 10,000 cents ($100.00). Attempt to debit 25,000 cents ($250.00).
  await assert.rejects(async () => {
    await ledgerService.recordJournalEntry({
      transactionRef: 'tx_overdraft_attempt',
      type: 'TRANSFER',
      description: 'Transfer exceeding balance',
      postings: [
        { accountCode: `LIABILITY:USER:${userId}:USD`, direction: 'DEBIT', amountCents: 25000n, currency: 'USD' },
        { accountCode: 'ASSET:BANK:USD', direction: 'CREDIT', amountCents: 25000n, currency: 'USD' }
      ]
    });
  }, /Insufficient balance/);

  // Verify balance remained untouched at 10,000 cents
  const userAcct = await ledgerService.getAccount(`LIABILITY:USER:${userId}:USD`);
  assert.equal(userAcct.currentBalanceCents, '10000');
});

test('LedgerService: Idempotency Key caches completed result and prevents duplicate debiting', async () => {
  const idempotencyKey = 'idem_key_transfer_001';
  const entryPayload = {
    transactionRef: 'tx_trf_30_usd',
    type: 'TRANSFER',
    description: 'Payment to invoice',
    postings: [
      { accountCode: `LIABILITY:USER:${userId}:USD`, direction: 'DEBIT', amountCents: 3000n, currency: 'USD' },
      { accountCode: 'ASSET:BANK:USD', direction: 'CREDIT', amountCents: 3000n, currency: 'USD' }
    ]
  };

  // 1st Execution
  const res1 = await ledgerService.recordJournalEntry(entryPayload, idempotencyKey, userId);
  assert.equal(res1.transactionRef, 'tx_trf_30_usd');

  // Verify balance is now 10000 - 3000 = 7000 cents
  const bal1 = await ledgerService.getAccount(`LIABILITY:USER:${userId}:USD`);
  assert.equal(bal1.currentBalanceCents, '7000');

  // 2nd Execution with identical idempotencyKey
  const res2 = await ledgerService.recordJournalEntry(entryPayload, idempotencyKey, userId);
  assert.equal(res2.transactionRef, 'tx_trf_30_usd');

  // Balance MUST remain 7000 cents (NO double-debiting!)
  const bal2 = await ledgerService.getAccount(`LIABILITY:USER:${userId}:USD`);
  assert.equal(bal2.currentBalanceCents, '7000');
});

test('LedgerService: Zombie Lock Recovery cleans expired in-flight locks', async () => {
  const zombieKey = 'idem_zombie_crash_key';
  const payload = { test: 'payload' };

  // Simulate a previous request that acquired lock but server crashed, and lock expired
  const compoundKey = `${userId}:${zombieKey}`;
  idempotencyService.records.set(compoundKey, {
    key: zombieKey,
    userId,
    endpoint: '/ledger/journal-entry',
    requestHash: idempotencyService.computeHash(payload),
    status: 'PROCESSING',
    expiresAt: new Date(Date.now() - 5000), // Expired 5 seconds ago!
    createdAt: new Date(Date.now() - 60000),
    updatedAt: new Date(Date.now() - 60000)
  });

  // Now an incoming request with the same key arrives
  // Rather than failing with 409 Conflict, it should detect the expired lock and recover!
  const lockResult = await idempotencyService.acquireLock(userId, zombieKey, '/ledger/journal-entry', payload);
  assert.equal(lockResult.isCached, false);

  const updatedRecord = idempotencyService.records.get(compoundKey);
  assert.equal(updatedRecord.status, 'PROCESSING');
  assert.ok(updatedRecord.expiresAt > new Date()); // Lock renewed!
});

test('LedgerService: Append-Only ledger history is preserved and immutable', async () => {
  const history = await ledgerService.getAccountPostings(`LIABILITY:USER:${userId}:USD`);
  assert.ok(history.length >= 2); // Deposit + Transfer
  for (const posting of history) {
    assert.equal(typeof posting.amountCents, 'bigint');
    assert.ok(posting.amountCents > 0n);
    assert.ok(posting.journalEntryId);
  }
});
