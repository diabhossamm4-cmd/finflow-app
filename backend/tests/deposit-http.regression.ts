import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import crypto from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';

// Dedicated FinFlow test database configuration
const DB_CONFIG = {
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || process.env.USER || 'mac',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'finflow_test_db'
};

test('Regression: POST /api/wallet/deposit HTTP request parses JSON body through NestJS ValidationPipe without stripping', async () => {
  const distBase = '../dist';
  const { AppModule } = await import(`${distBase}/src/app.module.js`);
  const { FinancialHttpExceptionFilter } = await import(`${distBase}/src/common/filters/http-exception.filter.js`);
  const pool = new pg.Pool(DB_CONFIG);

  // 1. Bootstrap real NestJS Application with identical global configuration as main.ts
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: true }
    })
  );
  app.useGlobalFilters(new FinancialHttpExceptionFilter());

  await app.listen(0);
  const server = app.getHttpServer();
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  try {
    // 2. Register & Login test user via HTTP to obtain valid Bearer token
    const userEmail = `http_dep_${Date.now()}@finflow.local`;
    const userPassword = 'StrongP@ssw0rd2026!';
    const userPin = '1234';

    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Deposit Regression User',
        email: userEmail,
        password: userPassword,
        pin: userPin
      })
    });
    assert.equal(regRes.status, 201, 'Registration must return 201');
    const regData = await regRes.json();
    const userId = regData.user.id;

    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: userEmail,
        password: userPassword
      })
    });
    assert.equal(loginRes.status, 200, 'Login must return 200');
    const loginData = await loginRes.json();
    const token = loginData.accessToken;
    assert.ok(token, 'Access token must be returned');

    // 3. Verify initial balance in PostgreSQL is 0 minor units
    const initialBalCheck = await pool.query(
      'SELECT wb.amount_cents FROM wallet_balances wb JOIN wallets w ON w.id = wb.wallet_id WHERE w.user_id = $1 AND wb.currency = $2;',
      [userId, 'USD']
    );
    assert.equal(initialBalCheck.rows[0].amount_cents, '0', 'Initial balance must be 0');

    // 4. Execute POST /api/wallet/deposit with exact HTTP headers and JSON body
    const idempotencyKey = crypto.randomUUID();
    const depositResponse = await fetch(`${baseUrl}/wallet/deposit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify({
        currency: 'USD',
        amountCents: '100000'
      })
    });

    // 5. Prove: The body reaches the controller, validation succeeds, returns HTTP 201
    assert.equal(depositResponse.status, 201, `Deposit must return HTTP 201 Created (got ${depositResponse.status})`);
    const depositData = await depositResponse.json();
    assert.equal(depositData.success, true);
    assert.equal(depositData.currency, 'USD');
    assert.equal(depositData.depositedAmountCents, '100000');
    assert.equal(depositData.currentBalanceCents, '100000');
    assert.equal(depositData.status, 'COMPLETED');
    assert.equal(depositData.isCached, false);

    // 6. Prove: USD balance increases by exactly 100000 minor units
    const updatedBalCheck = await pool.query(
      'SELECT wb.amount_cents FROM wallet_balances wb JOIN wallets w ON w.id = wb.wallet_id WHERE w.user_id = $1 AND wb.currency = $2;',
      [userId, 'USD']
    );
    assert.equal(updatedBalCheck.rows[0].amount_cents, '100000', 'USD balance must be exactly 100000 minor units');

    // 7. Prove: Double-entry ledger remains strictly balanced (SUM(amount) == 0)
    const journalCheck = await pool.query(
      'SELECT id, type, description FROM ledger_journal_entries WHERE transaction_ref = $1;',
      [depositData.transactionRef]
    );
    assert.equal(journalCheck.rows.length, 1, 'Journal entry must be recorded');
    assert.equal(journalCheck.rows[0].type, 'DEPOSIT');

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
    `, [depositData.transactionRef]);

    assert.equal(postingsCheck.rows.length, 2, 'Exactly 2 postings (Asset Debit + Liability Credit) required');
    const creditPosting = postingsCheck.rows.find(p => p.direction === 'CREDIT');
    const debitPosting = postingsCheck.rows.find(p => p.direction === 'DEBIT');
    assert.ok(creditPosting, 'Credit posting must exist');
    assert.ok(debitPosting, 'Debit posting must exist');
    assert.equal(creditPosting.amount_cents, '100000');
    assert.equal(debitPosting.amount_cents, '100000');
    assert.equal(creditPosting.amount_cents, debitPosting.amount_cents, 'Double-entry ledger postings must strictly balance (DEBIT == CREDIT)');

    // 8. Prove: Idempotency still works (exact same key returns cached response, zero balance mutation)
    const replayResponse = await fetch(`${baseUrl}/wallet/deposit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify({
        currency: 'USD',
        amountCents: '100000'
      })
    });
    assert.equal(replayResponse.status, 201, 'Replay with same idempotency key must return 201');
    const replayData = await replayResponse.json();
    assert.equal(replayData.isCached, true, 'Replayed deposit must have isCached: true');
    assert.equal(replayData.transactionRef, depositData.transactionRef, 'Replayed deposit must match original transactionRef');

    // Balance must NOT have doubled
    const finalBalCheck = await pool.query(
      'SELECT wb.amount_cents FROM wallet_balances wb JOIN wallets w ON w.id = wb.wallet_id WHERE w.user_id = $1 AND wb.currency = $2;',
      [userId, 'USD']
    );
    assert.equal(finalBalCheck.rows[0].amount_cents, '100000', 'Balance must remain 100000 after replayed idempotent deposit');

    // 9. Prove: snake_case payload compatibility {"currency": "USD", "amount_cents": "50000"} also works
    const snakeIdempotencyKey = crypto.randomUUID();
    const snakeDepositResponse = await fetch(`${baseUrl}/wallet/deposit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': snakeIdempotencyKey
      },
      body: JSON.stringify({
        currency: 'USD',
        amount_cents: '50000'
      })
    });
    assert.equal(snakeDepositResponse.status, 201, 'Snake_case deposit must also succeed with 201');
    const snakeData = await snakeDepositResponse.json();
    assert.equal(snakeData.success, true);
    assert.equal(snakeData.depositedAmountCents, '50000');
    assert.equal(snakeData.currentBalanceCents, '150000');
  } finally {
    await app.close();
    await pool.end();
  }
});
