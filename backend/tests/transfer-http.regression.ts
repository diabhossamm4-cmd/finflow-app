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

test('Regression: POST /api/transfers HTTP request parses JSON body and executes atomic transfer through NestJS ValidationPipe', async () => {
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
    const userEmail = `http_transfer_${Date.now()}@finflow.local`;
    const userPassword = 'StrongP@ssw0rd2026!';
    const userPin = '1234';

    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Transfer Regression User',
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

    // 3. Deposit USD 100,000 minor units ($1,000.00)
    const depKey = crypto.randomUUID();
    const depRes = await fetch(`${baseUrl}/wallet/deposit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': depKey
      },
      body: JSON.stringify({
        currency: 'USD',
        amountCents: '100000'
      })
    });
    assert.equal(depRes.status, 201, 'Deposit must return 201');

    // 4. Create Beneficiary: POST /api/beneficiaries
    const benRes = await fetch(`${baseUrl}/beneficiaries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        name: 'Alice Bank Recipient',
        type: 'BANK',
        accountIdentifier: 'US9988776655443322',
        currency: 'USD',
        bankName: 'Citibank N.A.',
        country: 'USA'
      })
    });
    assert.equal(benRes.status, 201, 'Beneficiary creation must return 201');
    const benData = await benRes.json();
    const beneficiaryId = benData.beneficiary.id;
    assert.ok(beneficiaryId, 'Beneficiary must return valid UUID');

    // 5. Execute Transfer: POST /api/transfers with camelCase payload
    const transferIdemKey = crypto.randomUUID();
    const transferRes = await fetch(`${baseUrl}/transfers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': transferIdemKey
      },
      body: JSON.stringify({
        beneficiaryId,
        currency: 'USD',
        amountCents: '20000',
        pin: '1234',
        reference: 'Project Milestone 1'
      })
    });

    assert.equal(transferRes.status, 201, `Transfer must return 201 Created (got ${transferRes.status})`);
    const transferData = await transferRes.json();
    assert.equal(transferData.success, true);
    assert.equal(transferData.transfer.status, 'COMPLETED');
    assert.equal(transferData.transfer.amount_cents, 20000);
    assert.equal(transferData.transfer.fee_cents, 100); // 0.5% of 20000 is 100 cents
    assert.equal(transferData.transfer.currency, 'USD');
    assert.equal(transferData.transfer.beneficiary_id, beneficiaryId);

    // 6. Verify Database Wallet Balance: 100000 - 20000 - 100 = 79900
    const balCheck = await pool.query(
      'SELECT wb.amount_cents FROM wallet_balances wb JOIN wallets w ON w.id = wb.wallet_id WHERE w.user_id = $1 AND wb.currency = $2;',
      [userId, 'USD']
    );
    assert.equal(balCheck.rows[0].amount_cents, '79900', 'USD wallet balance must reflect debit of amount + fee');

    // 7. Verify Idempotency Replay
    const replayRes = await fetch(`${baseUrl}/transfers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': transferIdemKey
      },
      body: JSON.stringify({
        beneficiaryId,
        currency: 'USD',
        amountCents: '20000',
        pin: '1234',
        reference: 'Project Milestone 1'
      })
    });
    assert.equal(replayRes.status, 201, 'Replayed transfer must return 201');
    const replayData = await replayRes.json();
    assert.equal(replayData.success, true);
    assert.equal(replayData.transfer.id, transferData.transfer.id, 'Replay must return identical transfer ID');

    // 8. Verify Wrong PIN Security Rejection
    const wrongPinRes = await fetch(`${baseUrl}/transfers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': crypto.randomUUID()
      },
      body: JSON.stringify({
        beneficiaryId,
        currency: 'USD',
        amountCents: '5000',
        pin: '9999'
      })
    });
    assert.equal(wrongPinRes.status, 401, 'Wrong PIN must return 401 Unauthorized');

    // 9. Verify snake_case payload compatibility
    const snakeRes = await fetch(`${baseUrl}/transfers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': crypto.randomUUID()
      },
      body: JSON.stringify({
        beneficiary_id: beneficiaryId,
        currency: 'USD',
        amount_cents: '5000',
        pin: '1234',
        reference: 'Snake Case Transfer'
      })
    });
    assert.equal(snakeRes.status, 201, 'Snake_case payload transfer must return 201');
    const snakeData = await snakeRes.json();
    assert.equal(snakeData.success, true);
    assert.equal(snakeData.transfer.amount_cents, 5000);
  } finally {
    await app.close();
    await pool.end();
  }
});
