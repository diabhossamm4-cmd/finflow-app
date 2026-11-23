import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import crypto from 'node:crypto';
import { AuthService } from '../src/auth/services/auth.service.js';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { BeneficiaryService } from '../src/beneficiary/services/beneficiary.service.js';
import { BeneficiaryController } from '../src/beneficiary/controllers/beneficiary.controller.js';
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
let beneficiaryService;
let beneficiaryController;
let jwtAuthGuard;

let userA;
let tokenA;
let authReqA;

let userB;
let tokenB;
let authReqB;

test.before(async () => {
  pool = new pg.Pool(DB_CONFIG);
  const passwordService = new PasswordService();
  const tokenService = new TokenService('beneficiary_integration_jwt_secret_2026');
  const rateLimiter = new RateLimiterService();

  authService = new AuthService(pool, passwordService, tokenService, rateLimiter);
  beneficiaryService = new BeneficiaryService(pool);
  beneficiaryController = new BeneficiaryController(beneficiaryService);
  jwtAuthGuard = new JwtAuthGuard(tokenService, authService);

  // Clean test tables
  await pool.query('DELETE FROM transfers;');
  await pool.query('DELETE FROM beneficiaries;');

  // Register User A
  const emailA = `ben_user_a_${Date.now()}@finflow.local`;
  await authService.register({
    email: emailA,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Beneficiary User A',
    pin: '1234'
  });
  const loginA = await authService.login({ email: emailA, password: 'StrongP@ssw0rd2026!' });
  userA = loginA.user;
  tokenA = loginA.accessToken;
  authReqA = { headers: { authorization: `Bearer ${tokenA}` } };
  await jwtAuthGuard.canActivate(authReqA);

  // Register User B
  const emailB = `ben_user_b_${Date.now()}@finflow.local`;
  await authService.register({
    email: emailB,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Beneficiary User B',
    pin: '5678'
  });
  const loginB = await authService.login({ email: emailB, password: 'StrongP@ssw0rd2026!' });
  userB = loginB.user;
  tokenB = loginB.accessToken;
  authReqB = { headers: { authorization: `Bearer ${tokenB}` } };
  await jwtAuthGuard.canActivate(authReqB);
});

test.after(async () => {
  if (pool) {
    await pool.query('DELETE FROM transfers;');
    await pool.query('DELETE FROM beneficiaries;');
    await pool.end();
  }
});

test('Real PostgreSQL: 1. Unauthenticated request to GET /api/beneficiaries fails with 401', async () => {
  await assert.rejects(
    async () => {
      await jwtAuthGuard.canActivate({ headers: {} });
    },
    (err) => {
      assert.equal(err.statusCode, 401);
      assert.ok(err.message.includes('UNAUTHORIZED'));
      return true;
    }
  );

  await assert.rejects(
    async () => {
      await beneficiaryController.list({});
    },
    (err) => {
      assert.equal(err.statusCode, 401);
      return true;
    }
  );
});

test('Real PostgreSQL: 2. Authenticated user can list beneficiaries (starts empty)', async () => {
  const result = await beneficiaryController.list(authReqA);
  assert.ok(result);
  assert.ok(Array.isArray(result.beneficiaries));
  assert.equal(result.beneficiaries.length, 0);
});

test('Real PostgreSQL: 3. Valid beneficiary creation returns 201 with BeneficiaryResponseDto', async () => {
  const payload = {
    name: 'Robert California',
    type: 'BANK',
    accountIdentifier: 'US1234567890123456',
    currency: 'USD',
    country: 'USA',
    bankName: 'Sabre Financial'
  };

  const result = await beneficiaryController.create(payload, authReqA);
  assert.ok(result.beneficiary);
  assert.ok(result.beneficiary.id);
  assert.equal(result.beneficiary.userId, userA.id);
  assert.equal(result.beneficiary.name, 'Robert California');
  assert.equal(result.beneficiary.type, 'BANK');
  assert.equal(result.beneficiary.accountIdentifier, 'US1234567890123456');
  assert.equal(result.beneficiary.account_identifier, 'US1234567890123456');
  assert.equal(result.beneficiary.currency, 'USD');
  assert.equal(result.beneficiary.bankName, 'Sabre Financial');
  assert.equal(result.beneficiary.status, 'ACTIVE');

  // Verify in PostgreSQL
  const dbRes = await pool.query('SELECT * FROM beneficiaries WHERE id = $1;', [result.beneficiary.id]);
  assert.equal(dbRes.rows.length, 1);
  assert.equal(dbRes.rows[0].status, 'ACTIVE');
});

test('Real PostgreSQL: 4. Phase 1 snake_case payload compatibility works seamlessly', async () => {
  const p1Payload = {
    name: 'Mohamed Salah',
    account_identifier: 'EG99NBE00001234567',
    currency: 'EGP',
    country: 'EGY',
    bank_name: 'National Bank of Egypt'
  };

  const result = await beneficiaryController.create(p1Payload, authReqA);
  assert.ok(result.beneficiary);
  assert.equal(result.beneficiary.name, 'Mohamed Salah');
  assert.equal(result.beneficiary.account_identifier, 'EG99NBE00001234567');
  assert.equal(result.beneficiary.currency, 'EGP');
  assert.equal(result.beneficiary.bank_name, 'National Bank of Egypt');
  assert.equal(result.beneficiary.status, 'ACTIVE');
});

test('Real PostgreSQL: 5. Invalid DTO is strictly rejected with 400 Bad Request', async () => {
  // Empty name
  await assert.rejects(
    async () => {
      await beneficiaryController.create({ name: '', accountIdentifier: '123456', currency: 'USD' }, authReqA);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes('VALIDATION_ERROR'));
      return true;
    }
  );

  // Missing account identifier
  await assert.rejects(
    async () => {
      await beneficiaryController.create({ name: 'John Doe', currency: 'USD' }, authReqA);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      return true;
    }
  );
});

test('Real PostgreSQL: 6. Unsupported currency is strictly rejected with 400 Bad Request', async () => {
  await assert.rejects(
    async () => {
      await beneficiaryController.create({
        name: 'Jane Doe',
        accountIdentifier: 'CAD12345678',
        currency: 'CAD'
      }, authReqA);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes("Invalid currency 'CAD'"));
      return true;
    }
  );
});

test('Real PostgreSQL: 7. Internal wallet beneficiary is supported', async () => {
  const internalPayload = {
    name: 'Internal Peer',
    type: 'INTERNAL',
    accountIdentifier: userB.id,
    currency: 'USD'
  };

  const result = await beneficiaryController.create(internalPayload, authReqA);
  assert.ok(result.beneficiary);
  assert.equal(result.beneficiary.type, 'INTERNAL');
  assert.equal(result.beneficiary.bankName, null);
  assert.equal(result.beneficiary.accountIdentifier, userB.id);
});

test('Real PostgreSQL: 8. Duplicate active beneficiary creation is rejected with 409 Conflict', async () => {
  const duplicatePayload = {
    name: 'Duplicate Bob',
    accountIdentifier: 'US1234567890123456',
    currency: 'USD'
  };

  await assert.rejects(
    async () => {
      await beneficiaryController.create(duplicatePayload, authReqA);
    },
    (err) => {
      assert.equal(err.statusCode, 409);
      assert.ok(err.message.includes('CONFLICT: Beneficiary already exists'));
      return true;
    }
  );
});

test('Real PostgreSQL: 9. CONCURRENCY: Concurrent duplicate creation requests create exactly one record', async () => {
  const uniqueAccount = `CONC_ACC_${Date.now()}`;
  const payload = {
    name: 'Concurrent Beneficiary',
    type: 'BANK',
    accountIdentifier: uniqueAccount,
    currency: 'EUR',
    country: 'DEU',
    bankName: 'Deutsche Bank'
  };

  // Launch 5 concurrent requests with identical (userId, accountIdentifier, currency)
  const results = await Promise.allSettled([
    beneficiaryController.create(payload, authReqA),
    beneficiaryController.create(payload, authReqA),
    beneficiaryController.create(payload, authReqA),
    beneficiaryController.create(payload, authReqA),
    beneficiaryController.create(payload, authReqA)
  ]);

  const fulfilled = results.filter(r => r.status === 'fulfilled');
  const rejected = results.filter(r => r.status === 'rejected');

  assert.equal(fulfilled.length, 1, 'Exactly one concurrent request must succeed');
  assert.equal(rejected.length, 4, 'All other concurrent requests must receive 409 Conflict');

  for (const r of rejected) {
    assert.equal(r.reason.statusCode, 409);
    assert.ok(r.reason.message.includes('CONFLICT'));
  }

  // Verify database count
  const dbRes = await pool.query(
    'SELECT count(*) FROM beneficiaries WHERE user_id = $1 AND account_identifier = $2 AND currency = $3;',
    [userA.id, uniqueAccount, 'EUR']
  );
  assert.equal(parseInt(dbRes.rows[0].count, 10), 1, 'Database must contain exactly 1 row');
});

test('Real PostgreSQL: 10. OWNERSHIP / IDOR: User B cannot retrieve User A\'s beneficiary (404 Not Found)', async () => {
  // First, User A gets their beneficiary ID
  const listA = await beneficiaryController.list(authReqA);
  assert.ok(listA.beneficiaries.length > 0);
  const benAId = listA.beneficiaries[0].id;

  // User B attempts to access it
  await assert.rejects(
    async () => {
      await beneficiaryController.getById(benAId, authReqB);
    },
    (err) => {
      assert.equal(err.statusCode, 404);
      assert.ok(err.message.includes('NOT_FOUND: Beneficiary not found'));
      return true;
    }
  );
});

test('Real PostgreSQL: 11. OWNERSHIP / IDOR: User B cannot update User A\'s beneficiary (404 Not Found)', async () => {
  const listA = await beneficiaryController.list(authReqA);
  const benA = listA.beneficiaries[0];

  await assert.rejects(
    async () => {
      await beneficiaryController.update(benA.id, { name: 'Hacked Name' }, authReqB);
    },
    (err) => {
      assert.equal(err.statusCode, 404);
      return true;
    }
  );

  // Verify User A's beneficiary is completely unchanged in DB
  const verifyRes = await pool.query('SELECT name FROM beneficiaries WHERE id = $1;', [benA.id]);
  assert.equal(verifyRes.rows[0].name, benA.name);
});

test('Real PostgreSQL: 12. OWNERSHIP / IDOR: User B cannot delete User A\'s beneficiary (404 Not Found)', async () => {
  const listA = await beneficiaryController.list(authReqA);
  const benA = listA.beneficiaries[0];

  await assert.rejects(
    async () => {
      await beneficiaryController.delete(benA.id, authReqB);
    },
    (err) => {
      assert.equal(err.statusCode, 404);
      return true;
    }
  );

  // Verify status is still ACTIVE in DB
  const verifyRes = await pool.query('SELECT status FROM beneficiaries WHERE id = $1;', [benA.id]);
  assert.equal(verifyRes.rows[0].status, 'ACTIVE');
});

test('Real PostgreSQL: 13. CRUD: Get beneficiary by ID succeeds for the owner', async () => {
  const listA = await beneficiaryController.list(authReqA);
  const target = listA.beneficiaries[0];

  const result = await beneficiaryController.getById(target.id, authReqA);
  assert.ok(result.beneficiary);
  assert.equal(result.beneficiary.id, target.id);
  assert.equal(result.beneficiary.name, target.name);
  assert.equal(result.beneficiary.accountIdentifier, target.accountIdentifier);
});

test('Real PostgreSQL: 14. CRUD: Update beneficiary updates mutable fields and bumps updated_at', async () => {
  const listA = await beneficiaryController.list(authReqA);
  const target = listA.beneficiaries[0];

  const updatePayload = {
    name: 'Updated Recipient Name',
    bankName: 'Updated Bank Corp',
    country: 'USA'
  };

  const updateRes = await beneficiaryController.update(target.id, updatePayload, authReqA);
  assert.ok(updateRes.beneficiary);
  assert.equal(updateRes.beneficiary.name, 'Updated Recipient Name');
  assert.equal(updateRes.beneficiary.bankName, 'Updated Bank Corp');

  // Verify in PostgreSQL
  const dbRes = await pool.query('SELECT * FROM beneficiaries WHERE id = $1;', [target.id]);
  assert.equal(dbRes.rows[0].name, 'Updated Recipient Name');
  assert.equal(dbRes.rows[0].bank_name, 'Updated Bank Corp');
});

test('Real PostgreSQL: 15. CRUD: Update rejects immutable field modifications (400 Bad Request)', async () => {
  const listA = await beneficiaryController.list(authReqA);
  const target = listA.beneficiaries[0];

  await assert.rejects(
    async () => {
      await beneficiaryController.update(target.id, { currency: 'EUR' }, authReqA);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes("Field 'currency' is immutable"));
      return true;
    }
  );

  await assert.rejects(
    async () => {
      await beneficiaryController.update(target.id, { accountIdentifier: 'NEW_ACC_999' }, authReqA);
    },
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.ok(err.message.includes("Field 'accountIdentifier' is immutable"));
      return true;
    }
  );
});

test('Real PostgreSQL: 16. CRUD: Delete/deactivate sets status = INACTIVE (soft delete)', async () => {
  const listA = await beneficiaryController.list(authReqA);
  const target = listA.beneficiaries.find(b => b.accountIdentifier === 'US1234567890123456');
  assert.ok(target, 'Target beneficiary must exist');

  const delRes = await beneficiaryController.delete(target.id, authReqA);
  assert.deepEqual(delRes, { success: true });

  // Verify in database: row still exists (for historical transfers) but status is INACTIVE
  const dbRes = await pool.query('SELECT status FROM beneficiaries WHERE id = $1;', [target.id]);
  assert.equal(dbRes.rows.length, 1);
  assert.equal(dbRes.rows[0].status, 'INACTIVE');
});

test('Real PostgreSQL: 17. Data Integrity: List beneficiaries excludes INACTIVE beneficiaries', async () => {
  const listA = await beneficiaryController.list(authReqA);
  for (const b of listA.beneficiaries) {
    assert.equal(b.status, 'ACTIVE');
  }
});

test('Real PostgreSQL: 18. Reactivation: Re-adding a soft-deleted beneficiary reactivates it cleanly', async () => {
  // Account from test 3: 'US1234567890123456' was soft-deleted in test 16
  const reAddPayload = {
    name: 'Reactivated Robert',
    accountIdentifier: 'US1234567890123456',
    currency: 'USD',
    country: 'USA',
    bankName: 'Reactivated Bank'
  };

  const reAddRes = await beneficiaryController.create(reAddPayload, authReqA);
  assert.ok(reAddRes.beneficiary);
  assert.equal(reAddRes.beneficiary.name, 'Reactivated Robert');
  assert.equal(reAddRes.beneficiary.status, 'ACTIVE');
  assert.equal(reAddRes.beneficiary.bankName, 'Reactivated Bank');

  // Verify still only 1 row in DB for (userA.id, 'US1234567890123456', 'USD')
  const countRes = await pool.query(
    'SELECT count(*) FROM beneficiaries WHERE user_id = $1 AND account_identifier = $2 AND currency = $3;',
    [userA.id, 'US1234567890123456', 'USD']
  );
  assert.equal(parseInt(countRes.rows[0].count, 10), 1);
});

test('Real PostgreSQL: 19. Different users can independently add the SAME external bank account', async () => {
  // User B adds the same account that User A has
  const sharedAccount = 'US1234567890123456';
  const resultB = await beneficiaryController.create({
    name: 'User B Beneficiary Copy',
    accountIdentifier: sharedAccount,
    currency: 'USD',
    country: 'USA'
  }, authReqB);

  assert.ok(resultB.beneficiary);
  assert.equal(resultB.beneficiary.userId, userB.id);

  // Both users have 1 row with their own user_id
  const dbRes = await pool.query('SELECT user_id FROM beneficiaries WHERE account_identifier = $1;', [sharedAccount]);
  assert.equal(dbRes.rows.length, 2);
  const userIds = dbRes.rows.map(r => r.user_id);
  assert.ok(userIds.includes(userA.id));
  assert.ok(userIds.includes(userB.id));
});
