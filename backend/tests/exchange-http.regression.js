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

test('Regression: POST /api/exchange/quote and POST /api/exchange HTTP requests parse JSON bodies without stripping', async () => {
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
    const userEmail = `http_fx_${Date.now()}@finflow.local`;
    const userPassword = 'StrongP@ssw0rd2026!';
    const userPin = '1234';

    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Exchange Regression User',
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

    // 3. Deposit USD 100,000 minor units to fund the exchange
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
    assert.equal(depRes.status, 201, 'Initial deposit must succeed');

    // 4. Request FX Quote: POST /api/exchange/quote
    const quotePayload = {
      fromCurrency: 'USD',
      toCurrency: 'EUR',
      sourceAmountCents: '50000'
    };

    const quoteRes = await fetch(`${baseUrl}/exchange/quote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(quotePayload)
    });

    assert.equal(quoteRes.status, 201, `Quote request must return 201 Created (got ${quoteRes.status})`);
    const quoteData = await quoteRes.json();

    assert.ok(quoteData.quoteId, 'Quote must return a quote ID');
    assert.equal(quoteData.fromCurrency, 'USD');
    assert.equal(quoteData.toCurrency, 'EUR');
    assert.equal(quoteData.sourceAmountCents, '50000');
    assert.ok(quoteData.targetAmountCents, 'Target amount must be calculated');
    assert.ok(quoteData.feeCents, 'Fee must be calculated');
    assert.ok(quoteData.rate, 'Exchange rate must be returned');
    assert.ok(new Date(quoteData.expiresAt) > new Date(), 'Quote must expire in the future');

    // 5. Execute Exchange: POST /api/exchange
    const execIdempotencyKey = crypto.randomUUID();
    const execRes = await fetch(`${baseUrl}/exchange`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': execIdempotencyKey
      },
      body: JSON.stringify({
        quoteId: quoteData.quoteId
      })
    });

    assert.equal(execRes.status, 201, `Execute exchange must return 201 Created (got ${execRes.status})`);
    const execData = await execRes.json();
    assert.equal(execData.success, true);
    assert.equal(execData.status, 'COMPLETED');
    assert.equal(execData.quoteId, quoteData.quoteId);
    assert.equal(execData.fromCurrency, 'USD');
    assert.equal(execData.toCurrency, 'EUR');
    assert.equal(execData.debitedCents, '50000');
    assert.equal(execData.creditedCents, quoteData.targetAmountCents);

    // 6. Verify in PostgreSQL database: balances updated correctly
    const balCheck = await pool.query(
      'SELECT wb.currency, wb.amount_cents FROM wallet_balances wb JOIN wallets w ON w.id = wb.wallet_id WHERE w.user_id = $1 ORDER BY wb.currency ASC;',
      [userId]
    );

    const usdRow = balCheck.rows.find(r => r.currency === 'USD');
    const eurRow = balCheck.rows.find(r => r.currency === 'EUR');

    // USD balance should be 100000 - 50000 = 50000
    const expectedUsd = 100000n - 50000n;
    assert.equal(BigInt(usdRow.amount_cents), expectedUsd, 'USD balance must be reduced by source amount (50000)');
    assert.equal(BigInt(eurRow.amount_cents), BigInt(quoteData.targetAmountCents), 'EUR balance must be credited with target amount');

    // 7. Verify Idempotency replay on POST /api/exchange
    const replayRes = await fetch(`${baseUrl}/exchange`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Idempotency-Key': execIdempotencyKey
      },
      body: JSON.stringify({
        quoteId: quoteData.quoteId
      })
    });

    assert.equal(replayRes.status, 201, 'Replayed exchange must return 201');
    const replayData = await replayRes.json();
    assert.equal(replayData.isCached, true, 'Replayed exchange must be cached');
    assert.equal(replayData.quoteId, quoteData.quoteId);

    // 8. Test snake_case quote request: POST /api/exchange/quote with from_currency, to_currency, source_amount_cents
    const snakeQuoteRes = await fetch(`${baseUrl}/exchange/quote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        from_currency: 'USD',
        to_currency: 'EUR',
        source_amount_cents: '10000'
      })
    });
    assert.equal(snakeQuoteRes.status, 201, 'Snake_case quote payload must also succeed with 201');
    const snakeQuoteData = await snakeQuoteRes.json();
    assert.equal(snakeQuoteData.fromCurrency, 'USD');
    assert.equal(snakeQuoteData.toCurrency, 'EUR');
    assert.equal(snakeQuoteData.sourceAmountCents, '10000');
  } finally {
    await app.close();
    await pool.end();
  }
});
