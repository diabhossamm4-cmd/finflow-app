import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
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

test('Regression: GET /api/kyc/status and POST /api/kyc/submit HTTP requests execute through NestJS ValidationPipe', async () => {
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
    // 2. Unauthenticated requests are rejected with 401
    const unauthStatus = await fetch(`${baseUrl}/kyc/status`);
    assert.equal(unauthStatus.status, 401, 'Unauthenticated GET /api/kyc/status must return 401');

    const unauthSubmit = await fetch(`${baseUrl}/kyc/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentType: 'PASSPORT', documentNumber: 'P12345678' })
    });
    assert.equal(unauthSubmit.status, 401, 'Unauthenticated POST /api/kyc/submit must return 401');

    // 3. Register & Login test user
    const userEmail = `http_kyc_${Date.now()}@finflow.local`;
    const userPassword = 'StrongP@ssw0rd2026!';
    const userPin = '1234';

    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'KYC Regression User',
        email: userEmail,
        password: userPassword,
        pin: userPin
      })
    });
    assert.equal(regRes.status, 201, 'Registration must return 201');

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

    // 4. Initial KYC status (UNVERIFIED)
    const statusRes1 = await fetch(`${baseUrl}/kyc/status`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    assert.equal(statusRes1.status, 200, 'GET /api/kyc/status must return 200');
    const statusData1 = await statusRes1.json();
    assert.equal(statusData1.status, 'NOT_STARTED');
    assert.equal(statusData1.tier, 'UNVERIFIED');
    assert.equal(statusData1.documentType, null);
    assert.equal(statusData1.documentRefMasked, null);
    assert.ok(statusData1.limits.USD, 'USD limit configuration must exist');
    assert.equal(statusData1.limits.USD.perTransactionLimitCents, '50000'); // $500.00
    assert.equal(statusData1.limits.USD.dailyLimitCents, '100000');         // $1,000.00
    assert.equal(statusData1.limits.USD.monthlyLimitCents, '500000');       // $5,000.00
    assert.equal(statusData1.limits.USD.currentDailyUsageCents, '0');
    assert.equal(statusData1.limits.USD.remainingDailyCents, '100000');

    // 5. Submit with empty body returns 400 Bad Request
    const emptySubmitRes = await fetch(`${baseUrl}/kyc/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({})
    });
    assert.equal(emptySubmitRes.status, 400, 'Empty KYC submit body must return 400');
    const emptySubmitData = await emptySubmitRes.json();
    assert.ok(emptySubmitData.message.includes('documentType'), 'Must mention documentType error');

    // 6. Submit with invalid documentType returns 400 Bad Request
    const invalidTypeRes = await fetch(`${baseUrl}/kyc/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        documentType: 'STUDENT_CARD',
        documentNumber: '12345678'
      })
    });
    assert.equal(invalidTypeRes.status, 400, 'Invalid documentType must return 400');

    // 7. Submit valid KYC documents (PASSPORT) returns 200 OK
    const submitRes = await fetch(`${baseUrl}/kyc/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        documentType: 'PASSPORT',
        documentNumber: 'P987654321'
      })
    });
    assert.equal(submitRes.status, 200, `Valid KYC submission must return 200 OK (got ${submitRes.status})`);
    const submitData = await submitRes.json();
    assert.equal(submitData.status, 'VERIFIED');
    assert.equal(submitData.tier, 'VERIFIED');
    assert.equal(submitData.documentType, 'PASSPORT');
    assert.equal(submitData.message, 'Simulated KYC verification approved');

    // 8. Subsequent GET /api/kyc/status reflects VERIFIED tier & upgraded limits
    const statusRes2 = await fetch(`${baseUrl}/kyc/status`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    assert.equal(statusRes2.status, 200, 'Subsequent GET /api/kyc/status must return 200');
    const statusData2 = await statusRes2.json();
    assert.equal(statusData2.status, 'VERIFIED');
    assert.equal(statusData2.tier, 'VERIFIED');
    assert.equal(statusData2.documentType, 'PASSPORT');
    assert.ok(statusData2.documentRefMasked.includes('*'), 'Document reference must be masked');
    assert.equal(statusData2.limits.USD.perTransactionLimitCents, '500000'); // $5,000.00
    assert.equal(statusData2.limits.USD.dailyLimitCents, '1000000');         // $10,000.00
    assert.equal(statusData2.limits.USD.monthlyLimitCents, '5000000');       // $50,000.00

    // 9. Phase 1 snake_case compatibility on another user
    const user2Email = `http_kyc_snake_${Date.now()}@finflow.local`;
    await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'KYC Snake User',
        email: user2Email,
        password: userPassword,
        pin: userPin
      })
    });
    const login2Res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user2Email, password: userPassword })
    });
    const login2Data = await login2Res.json();

    const snakeSubmitRes = await fetch(`${baseUrl}/kyc/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${login2Data.accessToken}`
      },
      body: JSON.stringify({
        document_type: 'national_id',
        document_number: 'ID-987654321'
      })
    });
    assert.equal(snakeSubmitRes.status, 200, 'Snake_case KYC submit must return 200');
    const snakeSubmitData = await snakeSubmitRes.json();
    assert.equal(snakeSubmitData.status, 'VERIFIED');
    assert.equal(snakeSubmitData.documentType, 'NATIONAL_ID');
  } finally {
    await app.close();
    await pool.end();
  }
});
