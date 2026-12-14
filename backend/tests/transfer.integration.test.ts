import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import crypto from 'node:crypto';
import { AuthService } from '../src/auth/services/auth.service.js';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { PostgresLedgerService } from '../src/ledger/postgres-ledger.service.js';
import { BeneficiaryService } from '../src/beneficiary/services/beneficiary.service.js';
import { WalletService } from '../src/wallet/services/wallet.service.js';
import { TransferService } from '../src/transfer/services/transfer.service.js';
import { TransferController } from '../src/transfer/controllers/transfer.controller.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { NotificationsService } from '../src/notifications/services/notifications.service.js';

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
let beneficiaryService;
let transferService;
let transferController;
let jwtAuthGuard;
let passwordService;

let alice;
let aliceToken;
let aliceReq;
let aliceWalletId;

let bob;
let bobToken;
let bobReq;
let bobWalletId;

let charlie;
let charlieToken;
let charlieReq;

let aliceBobBenId;
let bobAliceBenId;
let aliceBankBenId;

test.before(async () => {
  pool = new pg.Pool(DB_CONFIG);
  passwordService = new PasswordService();
  const tokenService = new TokenService('transfer_integration_jwt_secret_2026');
  const rateLimiter = new RateLimiterService();

  authService = new AuthService(pool, passwordService, tokenService, rateLimiter);
  ledgerService = new PostgresLedgerService(pool);
  walletService = new WalletService(pool, ledgerService);
  beneficiaryService = new BeneficiaryService(pool);
  transferService = new TransferService(pool, ledgerService, passwordService);
  transferController = new TransferController(transferService);
  jwtAuthGuard = new JwtAuthGuard(tokenService, authService);

  // Clean test tables
  await pool.query('DELETE FROM transfers;');
  await pool.query('DELETE FROM beneficiaries;');

  // 1. Register Alice (PIN: 1111)
  const emailA = `alice_transfer_${Date.now()}@finflow.local`;
  await authService.register({
    email: emailA,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Alice Transfer',
    pin: '1111'
  });
  const loginA = await authService.login({ email: emailA, password: 'StrongP@ssw0rd2026!' });
  alice = loginA.user;
  aliceToken = loginA.accessToken;
  aliceReq = { headers: { authorization: `Bearer ${aliceToken}` } };
  await jwtAuthGuard.canActivate(aliceReq);
  const aliceWalletRes = await pool.query('SELECT id FROM wallets WHERE user_id = $1;', [alice.id]);
  aliceWalletId = aliceWalletRes.rows[0].id;

  // 2. Register Bob (PIN: 2222)
  const emailB = `bob_transfer_${Date.now()}@finflow.local`;
  await authService.register({
    email: emailB,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Bob Transfer',
    pin: '2222'
  });
  const loginB = await authService.login({ email: emailB, password: 'StrongP@ssw0rd2026!' });
  bob = loginB.user;
  bobToken = loginB.accessToken;
  bobReq = { headers: { authorization: `Bearer ${bobToken}` } };
  await jwtAuthGuard.canActivate(bobReq);
  const bobWalletRes = await pool.query('SELECT id FROM wallets WHERE user_id = $1;', [bob.id]);
  bobWalletId = bobWalletRes.rows[0].id;

  // 3. Register Charlie (PIN: 3333)
  const emailC = `charlie_transfer_${Date.now()}@finflow.local`;
  await authService.register({
    email: emailC,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Charlie Transfer',
    pin: '3333'
  });
  const loginC = await authService.login({ email: emailC, password: 'StrongP@ssw0rd2026!' });
  charlie = loginC.user;
  charlieToken = loginC.accessToken;
  charlieReq = { headers: { authorization: `Bearer ${charlieToken}` } };
  await jwtAuthGuard.canActivate(charlieReq);

  // 4. Fund Alice: Deposit $1,000 (100,000 cents)
  await walletService.deposit(alice.id, { currency: 'USD', amountCents: 100000 }, `dep_alice_${Date.now()}`);

  // 5. Fund Bob: Deposit $500 (50,000 cents)
  await walletService.deposit(bob.id, { currency: 'USD', amountCents: 50000 }, `dep_bob_${Date.now()}`);

  // 6. Beneficiary: Alice adds Bob as INTERNAL beneficiary
  const benRes1 = await beneficiaryService.createBeneficiary(alice.id, {
    name: 'Bob Recipient',
    type: 'INTERNAL',
    accountIdentifier: bob.id,
    currency: 'USD'
  });
  aliceBobBenId = benRes1.beneficiary.id;

  // 7. Beneficiary: Bob adds Alice as INTERNAL beneficiary
  const benRes2 = await beneficiaryService.createBeneficiary(bob.id, {
    name: 'Alice Recipient',
    type: 'INTERNAL',
    accountIdentifier: alice.id,
    currency: 'USD'
  });
  bobAliceBenId = benRes2.beneficiary.id;

  // 8. Beneficiary: Alice adds external BANK beneficiary
  const benRes3 = await beneficiaryService.createBeneficiary(alice.id, {
    name: 'External Bank Corp',
    type: 'BANK',
    accountIdentifier: 'US880001000200030004',
    currency: 'USD',
    country: 'USA',
    bankName: 'JPMorgan Chase'
  });
  aliceBankBenId = benRes3.beneficiary.id;
});

test.after(async () => {
  if (pool) {
    await pool.end();
  }
});

test('Real PostgreSQL: 1. Unauthenticated transfer request is rejected with 401', async () => {
  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 1000, pin: '1111' }, {});
    },
    (err) => {
      assert.equal(err.statusCode, 401);
      return true;
    }
  );
});

test('Real PostgreSQL: 2. Authenticated transfer succeeds and returns 201 with updated balances', async () => {
  const idempotencyKey = `transfer_success_${Date.now()}`;
  const payload = {
    beneficiary_id: aliceBobBenId,
    currency: 'USD',
    amount_cents: 10000, // $100.00
    pin: '1111',
    reference: 'Dinner Split'
  };

  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': idempotencyKey } };
  const result = await transferController.transfer(payload, req);

  assert.equal(result.success, true);
  assert.ok(result.transfer);
  assert.equal(result.transfer.status, 'COMPLETED');
  assert.equal(result.transfer.amount_cents, 10000);
  assert.equal(result.transfer.fee_cents, 50); // 0.5% with min 50 cents
  assert.equal(result.transfer.currency, 'USD');
  assert.equal(result.transfer.beneficiary_name, 'Bob Recipient');

  // Verify Alice balance: 100,000 - 10,050 = 89,950 cents
  const aliceBalanceRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [aliceWalletId, 'USD']
  );
  assert.equal(aliceBalanceRes.rows[0].amount_cents, '89950');

  // Verify Bob balance: 50,000 + 10,000 = 60,000 cents
  const bobBalanceRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [bobWalletId, 'USD']
  );
  assert.equal(bobBalanceRes.rows[0].amount_cents, '60000');
});

test('Real PostgreSQL: 3. CRITICAL CONSISTENCY CHECK: Materialized balances == Implied ledger balances', async () => {
  // Alice implied balance
  const aliceLedgerRes = await pool.query(`
    SELECT
      COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE -amount_cents END), 0) AS implied_balance
    FROM ledger_postings lp
    JOIN ledger_accounts la ON lp.account_id = la.id
    WHERE la.code = $1;
  `, [`LIABILITY:USER:${alice.id}:USD`]);

  const aliceMatRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [aliceWalletId, 'USD']
  );
  assert.equal(aliceMatRes.rows[0].amount_cents, aliceLedgerRes.rows[0].implied_balance);

  // Bob implied balance
  const bobLedgerRes = await pool.query(`
    SELECT
      COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE -amount_cents END), 0) AS implied_balance
    FROM ledger_postings lp
    JOIN ledger_accounts la ON lp.account_id = la.id
    WHERE la.code = $1;
  `, [`LIABILITY:USER:${bob.id}:USD`]);

  const bobMatRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [bobWalletId, 'USD']
  );
  assert.equal(bobMatRes.rows[0].amount_cents, bobLedgerRes.rows[0].implied_balance);
});

test('Real PostgreSQL: 4. Double-Entry Invariant: All transfer ledger entries balance to zero per currency', async () => {
  const imbalanceRes = await pool.query(`
    SELECT journal_entry_id, currency,
      SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE -amount_cents END) AS delta
    FROM ledger_postings
    GROUP BY journal_entry_id, currency
    HAVING SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE -amount_cents END) != 0;
  `);

  assert.equal(imbalanceRes.rows.length, 0, 'Every journal entry must have delta == 0');
});

test('Real PostgreSQL: 5. External Bank Transfer credits clearing account and debits sender', async () => {
  const idempotencyKey = `transfer_bank_${Date.now()}`;
  const payload = {
    beneficiary_id: aliceBankBenId,
    currency: 'USD',
    amount_cents: 20000, // $200.00 -> Fee is 0.5% * 20000 = 100 cents ($1.00)
    pin: '1111',
    reference: 'Vendor Payment'
  };

  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': idempotencyKey } };
  const result = await transferController.transfer(payload, req);

  assert.equal(result.success, true);
  assert.equal(result.transfer.fee_cents, 100);
  assert.equal(result.transfer.amount_cents, 20000);

  // Alice: 89,950 - (20,000 + 100) = 69,850 cents
  const aliceBalanceRes = await pool.query(
    'SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;',
    [aliceWalletId, 'USD']
  );
  assert.equal(aliceBalanceRes.rows[0].amount_cents, '69850');
});

test('Real PostgreSQL: 6. Invalid DTO parameters and negative/zero amounts are rejected with 400', async () => {
  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `idem_bad_${Date.now()}` } };

  // Zero amount
  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 0, pin: '1111' }, req);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes('VALIDATION_ERROR'));
      return true;
    }
  );

  // Float amount
  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 50.5, pin: '1111' }, req);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      return true;
    }
  );
});

test('Real PostgreSQL: 7. Missing or invalid security PIN fails with 401 Unauthorized without balance change', async () => {
  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `idem_bad_pin_${Date.now()}` } };

  const prevBalanceRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  const prevAmount = prevBalanceRes.rows[0].amount_cents;

  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 5000, pin: '9999' }, req);
    },
    (err) => {
      assert.equal(err.statusCode, 401);
      assert.ok(err.message.includes('UNAUTHORIZED: Invalid security PIN'));
      return true;
    }
  );

  // Verify Alice balance did NOT change
  const postBalanceRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  assert.equal(postBalanceRes.rows[0].amount_cents, prevAmount);
});

test('Real PostgreSQL: 8. Insufficient funds fails with 422 and does NOT alter balances or ledger', async () => {
  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `idem_insufficient_${Date.now()}` } };

  const prevBalanceRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  const prevAmount = prevBalanceRes.rows[0].amount_cents;

  await assert.rejects(
    async () => {
      // Alice has ~69,850 cents ($698.50). Request $5,000.00
      await transferController.transfer({ beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 500000, pin: '1111' }, req);
    },
    (err) => {
      assert.equal(err.statusCode, 422);
      assert.equal(err.message, 'INSUFFICIENT_FUNDS');
      return true;
    }
  );

  const postBalanceRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  assert.equal(postBalanceRes.rows[0].amount_cents, prevAmount);

  // Verify Transfer Failed notification was created for Alice
  await assert.rejects(
    transferController.transfer({ beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 500000, pin: '1111' }, req),
    { message: 'INSUFFICIENT_FUNDS' }
  );
  const notifRes = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 AND event_key = $2;`,
    [alice.id, `transfer_failed_${req.headers['Idempotency-Key']}`]
  );
  assert.equal(notifRes.rows.length, 1, 'Transfer Failed notification must be created');
  assert.ok(notifRes.rows[0].message.includes('Insufficient balance'));
  const failures = await pool.query(
    `SELECT COUNT(*) FROM audit_logs WHERE user_id = $1 AND action = 'TRANSFER_FAILED';`,
    [alice.id]
  );
  assert.equal(failures.rows[0].count, '1');
});

test('Real PostgreSQL: 9. Self-transfer is strictly rejected with 400 Bad Request', async () => {
  // Alice adds herself as beneficiary
  const selfBen = await beneficiaryService.createBeneficiary(alice.id, {
    name: 'Alice Self',
    type: 'INTERNAL',
    accountIdentifier: alice.id,
    currency: 'USD'
  });

  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `idem_self_${Date.now()}` } };

  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: selfBen.beneficiary.id, currency: 'USD', amount_cents: 1000, pin: '1111' }, req);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes('Cannot transfer money to yourself'));
      return true;
    }
  );
});

test('Real PostgreSQL: 10. Cross-user beneficiary usage is rejected with 404 (IDOR Protection)', async () => {
  // Bob tries to use Alice's beneficiary (aliceBankBenId)
  const req = { ...bobReq, headers: { ...bobReq.headers, 'Idempotency-Key': `idem_idor_ben_${Date.now()}` } };

  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: aliceBankBenId, currency: 'USD', amount_cents: 1000, pin: '2222' }, req);
    },
    (err) => {
      assert.equal(err.statusCode, 404);
      assert.ok(err.message.includes('NOT_FOUND: Beneficiary not found'));
      return true;
    }
  );
});

test('Real PostgreSQL: 11. Inactive beneficiary cannot be used for a transfer (400 Bad Request)', async () => {
  // Soft-delete the external bank beneficiary
  await beneficiaryService.deleteBeneficiary(alice.id, aliceBankBenId);

  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `idem_inactive_ben_${Date.now()}` } };

  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: aliceBankBenId, currency: 'USD', amount_cents: 1000, pin: '1111' }, req);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes('Beneficiary is inactive'));
      return true;
    }
  );

  // Reactivate for future tests
  await beneficiaryService.createBeneficiary(alice.id, {
    name: 'External Bank Corp',
    type: 'BANK',
    accountIdentifier: 'US880001000200030004',
    currency: 'USD',
    country: 'USA'
  });
});

test('Real PostgreSQL: 12. Idempotency Key returns cached response on duplicate request', async () => {
  const idempotencyKey = `idem_cached_${Date.now()}`;
  const payload = {
    beneficiary_id: aliceBobBenId,
    currency: 'USD',
    amount_cents: 5000,
    pin: '1111',
    reference: 'Idempotency Test'
  };

  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': idempotencyKey } };

  const call1 = await transferController.transfer(payload, req);
  const balanceAfter1 = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);

  // Call 2 with identical key
  const call2 = await transferController.transfer(payload, req);
  const balanceAfter2 = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);

  assert.equal(call1.transfer.id, call2.transfer.id);
  assert.equal(balanceAfter1.rows[0].amount_cents, balanceAfter2.rows[0].amount_cents, 'Duplicate call must NOT deduct money again');
});

test('Real PostgreSQL: 13. Idempotency Key reuse with DIFFERENT payload is rejected with 409 Conflict', async () => {
  const idempotencyKey = `idem_reuse_conflict_${Date.now()}`;
  const payload1 = {
    beneficiary_id: aliceBobBenId,
    currency: 'USD',
    amount_cents: 2000,
    pin: '1111'
  };

  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': idempotencyKey } };
  await transferController.transfer(payload1, req);

  // Second call: same idempotency key, but amount is 5000
  const payload2 = {
    beneficiary_id: aliceBobBenId,
    currency: 'USD',
    amount_cents: 5000,
    pin: '1111'
  };

  await assert.rejects(
    async () => {
      await transferController.transfer(payload2, req);
    },
    (err) => {
      assert.equal(err.statusCode, 409);
      assert.ok(err.message.includes('CONFLICT: Idempotency key was already used with a different request payload'));
      return true;
    }
  );
});

test('Real PostgreSQL: 14. DOUBLE-SPEND CONCURRENCY TEST: Exactly one transfer succeeds when balance is exact', async () => {
  // Charlie has 0 USD balance initially. Deposit exactly $100.50 (10,050 cents)
  // Which covers exactly ONE $100.00 transfer (10,000 amount + 50 fee = 10,050 total debit)
  await walletService.deposit(charlie.id, { currency: 'USD', amountCents: 10050 }, `dep_charlie_${Date.now()}`);

  const charlieBen = await beneficiaryService.createBeneficiary(charlie.id, {
    name: 'Charlie to Bob',
    type: 'INTERNAL',
    accountIdentifier: bob.id,
    currency: 'USD'
  });

  const payloadA = { beneficiary_id: charlieBen.beneficiary.id, currency: 'USD', amount_cents: 10000, pin: '3333' };
  const payloadB = { beneficiary_id: charlieBen.beneficiary.id, currency: 'USD', amount_cents: 10000, pin: '3333' };

  const reqA = { ...charlieReq, headers: { ...charlieReq.headers, 'Idempotency-Key': `double_spend_A_${Date.now()}` } };
  const reqB = { ...charlieReq, headers: { ...charlieReq.headers, 'Idempotency-Key': `double_spend_B_${Date.now()}` } };

  // Launch both simultaneously
  const results = await Promise.allSettled([
    transferController.transfer(payloadA, reqA),
    transferController.transfer(payloadB, reqB)
  ]);

  const fulfilled = results.filter(r => r.status === 'fulfilled');
  const rejected = results.filter(r => r.status === 'rejected');

  assert.equal(fulfilled.length, 1, 'Exactly one concurrent transfer must succeed');
  assert.equal(rejected.length, 1, 'The other transfer must fail due to insufficient funds');
  assert.equal(rejected[0].reason.statusCode, 422);

  // Verify Charlie final balance is exactly $0 (0 cents)
  const charlieWalletRes = await pool.query('SELECT id FROM wallets WHERE user_id = $1;', [charlie.id]);
  const charlieBalanceRes = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [charlieWalletRes.rows[0].id, 'USD']);
  assert.equal(charlieBalanceRes.rows[0].amount_cents, '0');
});

test('Real PostgreSQL: 15. OPPOSITE-DIRECTION CONCURRENCY: Alice -> Bob and Bob -> Alice execute without DEADLOCK', async () => {
  // Alice transfers $10.00 to Bob while Bob simultaneously transfers $10.00 to Alice
  const payloadAliceToBob = { beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 1000, pin: '1111', reference: 'Alice to Bob' };
  const payloadBobToAlice = { beneficiary_id: bobAliceBenId, currency: 'USD', amount_cents: 1000, pin: '2222', reference: 'Bob to Alice' };

  const reqA = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `opp_A_${Date.now()}` } };
  const reqB = { ...bobReq, headers: { ...bobReq.headers, 'Idempotency-Key': `opp_B_${Date.now()}` } };

  // Execute simultaneously 5 times in a loop to aggressively test lock ordering
  for (let i = 0; i < 3; i++) {
    const loopReqA = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `opp_A_${i}_${Date.now()}` } };
    const loopReqB = { ...bobReq, headers: { ...bobReq.headers, 'Idempotency-Key': `opp_B_${i}_${Date.now()}` } };

    const results = await Promise.allSettled([
      transferController.transfer(payloadAliceToBob, loopReqA),
      transferController.transfer(payloadBobToAlice, loopReqB)
    ]);

    for (const r of results) {
      assert.equal(r.status, 'fulfilled', 'Both opposite-direction transfers must succeed without deadlock');
    }
  }

  // Verify double-entry ledger is still perfectly balanced
  const deltaRes = await pool.query(`
    SELECT currency, SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE -amount_cents END) AS delta
    FROM ledger_postings GROUP BY currency HAVING SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE -amount_cents END) != 0;
  `);
  assert.equal(deltaRes.rows.length, 0);
});

test('Real PostgreSQL: 16. Transaction Rollback on forced ledger failure restores all balances', async () => {
  const aliceBalBefore = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  const bobBalBefore = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [bobWalletId, 'USD']);

  // Temporarily stub ledgerService.recordJournalEntry to throw
  const originalRecord = ledgerService.recordJournalEntry;
  ledgerService.recordJournalEntry = async () => {
    throw new Error('SIMULATED_POSTGRES_LEDGER_IO_FAILURE');
  };

  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': `rollback_test_${Date.now()}` } };

  await assert.rejects(
    async () => {
      await transferController.transfer({ beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 5000, pin: '1111' }, req);
    },
    (err) => {
      assert.equal(err.message, 'SIMULATED_POSTGRES_LEDGER_IO_FAILURE');
      return true;
    }
  );

  // Restore stub
  ledgerService.recordJournalEntry = originalRecord;

  // Verify Alice and Bob balances were completely rolled back
  const aliceBalAfter = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  const bobBalAfter = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [bobWalletId, 'USD']);

  assert.equal(aliceBalAfter.rows[0].amount_cents, aliceBalBefore.rows[0].amount_cents);
  assert.equal(bobBalAfter.rows[0].amount_cents, bobBalBefore.rows[0].amount_cents);
});

test('Real PostgreSQL: 17. User A cannot view User B\'s transfer history (IDOR Protection)', async () => {
  // Alice lists her transfers
  const aliceTransfers = await transferController.list(aliceReq);
  assert.ok(aliceTransfers.transfers.length > 0);
  const aliceTxId = aliceTransfers.transfers[0].id;

  // Bob tries to get Alice's transfer by ID
  await assert.rejects(
    async () => {
      await transferController.getById(aliceTxId, bobReq);
    },
    (err) => {
      assert.equal(err.statusCode, 404);
      assert.ok(err.message.includes('NOT_FOUND: Transfer not found'));
      return true;
    }
  );

  // Bob's list does not contain any of Alice's transfers
  const bobTransfers = await transferController.list(bobReq);
  for (const t of bobTransfers.transfers) {
    assert.equal(t.userId, bob.id);
  }
});

test('Real PostgreSQL: 18. Transfer State Machine: COMPLETED is terminal; transition to REVERSED is blocked without financial reversal workflow', async () => {
  const aliceTransfers = await transferController.list(aliceReq);
  const targetTx = aliceTransfers.transfers[0];

  const balBefore = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);

  // Transition to REVERSED must be strictly rejected
  await assert.rejects(
    async () => {
      await transferService.updateTransferStatus(alice.id, targetTx.id, 'REVERSED');
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes('INVALID_STATE_TRANSITION'));
      return true;
    }
  );

  // Status in database must remain COMPLETED
  const checkTx = await pool.query('SELECT status FROM transfers WHERE id = $1;', [targetTx.id]);
  assert.equal(checkTx.rows[0].status, 'COMPLETED');

  // Balances must remain unchanged
  const balAfter = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  assert.equal(balAfter.rows[0].amount_cents, balBefore.rows[0].amount_cents);
});

test('Real PostgreSQL: 19. Historical transfers remain queryable and auditable in database', async () => {
  const res = await pool.query('SELECT count(*) FROM transfers WHERE user_id = $1;', [alice.id]);
  assert.ok(parseInt(res.rows[0].count, 10) > 0);
});

test('Real PostgreSQL: 20. Same idempotency key used by two different users succeeds independently', async () => {
  const sharedKey = `shared_cross_user_key_${Date.now()}`;

  // Alice sends $5.00 to Bob using sharedKey
  const payloadA = { beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 500, pin: '1111' };
  const reqA = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': sharedKey } };
  const resultA = await transferController.transfer(payloadA, reqA);

  assert.equal(resultA.success, true);
  assert.equal(resultA.transfer.amount_cents, 500);

  // Bob sends $5.00 to Alice using the EXACT SAME sharedKey
  const payloadB = { beneficiary_id: bobAliceBenId, currency: 'USD', amount_cents: 500, pin: '2222' };
  const reqB = { ...bobReq, headers: { ...bobReq.headers, 'Idempotency-Key': sharedKey } };
  const resultB = await transferController.transfer(payloadB, reqB);

  assert.equal(resultB.success, true);
  assert.equal(resultB.transfer.amount_cents, 500);
  assert.notEqual(resultA.transfer.id, resultB.transfer.id, 'Transfers must be distinct');

  // Verify in transfers table: both rows exist with the same idempotency_key under different user_ids
  const dbTransfers = await pool.query(
    'SELECT id, user_id, idempotency_key FROM transfers WHERE idempotency_key = $1 ORDER BY created_at ASC;',
    [sharedKey]
  );
  assert.equal(dbTransfers.rows.length, 2, 'Database must contain 2 rows with the same idempotency key for different users');
  assert.equal(dbTransfers.rows[0].user_id, alice.id);
  assert.equal(dbTransfers.rows[1].user_id, bob.id);

  // Verify in idempotency_records: both records exist independently
  const dbIdem = await pool.query(
    'SELECT key, user_id, status FROM idempotency_records WHERE key = $1;',
    [sharedKey]
  );
  assert.equal(dbIdem.rows.length, 2);
});

test('Real PostgreSQL: 21. Concurrent different users using the SAME idempotency key do not conflict', async () => {
  const sharedRaceKey = `race_shared_key_${Date.now()}`;

  const payloadA = { beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 1000, pin: '1111' };
  const payloadB = { beneficiary_id: bobAliceBenId, currency: 'USD', amount_cents: 1000, pin: '2222' };

  const reqA = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': sharedRaceKey } };
  const reqB = { ...bobReq, headers: { ...bobReq.headers, 'Idempotency-Key': sharedRaceKey } };

  // Launch concurrently
  const [resA, resB] = await Promise.all([
    transferController.transfer(payloadA, reqA),
    transferController.transfer(payloadB, reqB)
  ]);

  assert.equal(resA.success, true);
  assert.equal(resB.success, true);
  assert.notEqual(resA.transfer.id, resB.transfer.id);

  // Verify DB contains both records
  const dbRes = await pool.query('SELECT count(*) FROM transfers WHERE idempotency_key = $1;', [sharedRaceKey]);
  assert.equal(parseInt(dbRes.rows[0].count, 10), 2);
});

test('Real PostgreSQL: 22. Concurrent same-user requests with the SAME key create exactly one financial effect', async () => {
  const sameUserKey = `same_user_race_${Date.now()}`;
  const payload = { beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 1000, pin: '1111' };
  const req = { ...aliceReq, headers: { ...aliceReq.headers, 'Idempotency-Key': sameUserKey } };

  const balBefore = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);

  // Launch 3 simultaneous requests with exact same user and key
  const results = await Promise.all([
    transferController.transfer(payload, req),
    transferController.transfer(payload, req),
    transferController.transfer(payload, req)
  ]);

  // All 3 return identical transfer ID
  assert.equal(results[0].transfer.id, results[1].transfer.id);
  assert.equal(results[1].transfer.id, results[2].transfer.id);

  // Alice balance decreases by exactly 1 transfer (1000 amount + 50 fee = 1050 cents)
  const balAfter = await pool.query('SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = $2;', [aliceWalletId, 'USD']);
  assert.equal(BigInt(balBefore.rows[0].amount_cents) - BigInt(balAfter.rows[0].amount_cents), 1050n);

  const transferId = results[0].transfer.id;
  const notifications = await pool.query(`SELECT user_id, event_key, metadata FROM notifications WHERE event_key = ANY($1);`, [
    [`transfer_out_${transferId}`, `transfer_in_${transferId}`]
  ]);
  assert.equal(notifications.rows.length, 2);
  assert.ok(notifications.rows.some((row) => row.user_id === alice.id && row.event_key === `transfer_out_${transferId}`));
  assert.ok(notifications.rows.some((row) => row.user_id === bob.id && row.event_key === `transfer_in_${transferId}`));
  for (const { metadata } of notifications.rows) assert.deepEqual(metadata, { transferId });
});

test('Real PostgreSQL: a notification failure rolls back settlement and the same key can be retried', async (t) => {
  const notifications = new NotificationsService(pool);
  const createNotification = notifications.createNotification.bind(notifications);
  t.mock.method(notifications, 'createNotification', async (userId, params, client) => {
    if (userId === bob.id) throw new Error('Simulated failure writing the incoming notification');
    return createNotification(userId, params, client);
  });

  const transferWithFailure = new TransferService(pool, ledgerService, passwordService, undefined, undefined, notifications);
  const payload = { beneficiary_id: aliceBobBenId, currency: 'USD', amount_cents: 1000, pin: '1111' };
  const key = `notification_failure_${crypto.randomUUID()}`;

  const getSnapshot = async () => (await pool.query(
    `SELECT (SELECT amount_cents FROM wallet_balances WHERE wallet_id = $1 AND currency = 'USD') AS sender_balance,
            (SELECT amount_cents FROM wallet_balances WHERE wallet_id = $2 AND currency = 'USD') AS receiver_balance,
            (SELECT COUNT(*) FROM notifications WHERE user_id IN ($3, $4)) AS notifications,
            (SELECT COUNT(*) FROM idempotency_records WHERE user_id = $3 AND key = $5) AS idempotency_records,
            (SELECT COUNT(*) FROM transfers WHERE user_id = $3 AND idempotency_key = $5) AS transfers;`,
    [aliceWalletId, bobWalletId, alice.id, bob.id, key]
  )).rows[0];

  const before = await getSnapshot();
  await assert.rejects(transferWithFailure.executeTransfer(alice.id, payload, key), /Simulated failure/);
  assert.deepEqual(await getSnapshot(), before);

  const result = await transferService.executeTransfer(alice.id, payload, key);
  assert.equal(result.success, true);
  const afterRetry = await getSnapshot();
  assert.equal(afterRetry.transfers, '1');
  assert.equal(afterRetry.idempotency_records, '1');
  assert.equal(BigInt(before.sender_balance) - BigInt(afterRetry.sender_balance), 1050n);
  assert.equal(BigInt(afterRetry.receiver_balance) - BigInt(before.receiver_balance), 1000n);
  assert.equal(BigInt(afterRetry.notifications) - BigInt(before.notifications), 2n);
});
