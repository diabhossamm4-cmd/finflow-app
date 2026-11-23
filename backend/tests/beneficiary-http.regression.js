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

test('Regression: POST and PATCH /api/beneficiaries HTTP requests parse JSON bodies and execute CRUD through NestJS ValidationPipe', async () => {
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
    const userEmail = `http_beneficiary_${Date.now()}@finflow.local`;
    const userPassword = 'StrongP@ssw0rd2026!';
    const userPin = '1234';

    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Beneficiary Regression User',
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

    // 3. Create Beneficiary: POST /api/beneficiaries with complete JSON body
    const createRes = await fetch(`${baseUrl}/beneficiaries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        name: 'Jane Doe Bank',
        type: 'BANK',
        accountIdentifier: 'US880001000200030004',
        currency: 'USD',
        bankName: 'JPMorgan Chase',
        country: 'USA'
      })
    });

    assert.equal(createRes.status, 201, `Create beneficiary must return 201 Created (got ${createRes.status})`);
    const createData = await createRes.json();
    assert.ok(createData.beneficiary, 'Must return beneficiary object');
    assert.equal(createData.beneficiary.name, 'Jane Doe Bank');
    assert.equal(createData.beneficiary.type, 'BANK');
    assert.equal(createData.beneficiary.accountIdentifier, 'US880001000200030004');
    assert.equal(createData.beneficiary.currency, 'USD');
    assert.equal(createData.beneficiary.bankName, 'JPMorgan Chase');
    assert.equal(createData.beneficiary.country, 'USA');
    assert.equal(createData.beneficiary.status, 'ACTIVE');
    const beneficiaryId = createData.beneficiary.id;
    assert.ok(beneficiaryId, 'Beneficiary ID must be a valid UUID');

    // 4. Update Beneficiary: PATCH /api/beneficiaries/{id} with mutable fields
    const patchRes = await fetch(`${baseUrl}/beneficiaries/${beneficiaryId}`, {
      method: 'POST' === 'PATCH' ? 'POST' : 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        name: 'Jane Doe Updated Bank',
        bankName: 'Chase Manhattan'
      })
    });

    assert.equal(patchRes.status, 200, `Patch beneficiary must return 200 OK (got ${patchRes.status})`);
    const patchData = await patchRes.json();
    assert.equal(patchData.beneficiary.name, 'Jane Doe Updated Bank');
    assert.equal(patchData.beneficiary.bankName, 'Chase Manhattan');
    assert.equal(patchData.beneficiary.accountIdentifier, 'US880001000200030004'); // unchanged

    // 5. Update Beneficiary with immutable field rejection check
    const immutableRes = await fetch(`${baseUrl}/beneficiaries/${beneficiaryId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        currency: 'EUR'
      })
    });
    assert.equal(immutableRes.status, 400, 'Attempt to modify immutable currency must be rejected with 400');
    const immutableData = await immutableRes.json();
    assert.ok(immutableData.message.includes('immutable'), 'Error message must specify immutable field');

    // 6. Get Beneficiary by ID: GET /api/beneficiaries/{id}
    const getRes = await fetch(`${baseUrl}/beneficiaries/${beneficiaryId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    assert.equal(getRes.status, 200, 'Get beneficiary by ID must return 200');
    const getData = await getRes.json();
    assert.equal(getData.beneficiary.id, beneficiaryId);
    assert.equal(getData.beneficiary.name, 'Jane Doe Updated Bank');

    // 7. List Beneficiaries: GET /api/beneficiaries
    const listRes = await fetch(`${baseUrl}/beneficiaries`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    assert.equal(listRes.status, 200, 'List beneficiaries must return 200');
    const listData = await listRes.json();
    assert.ok(Array.isArray(listData.beneficiaries), 'Beneficiaries must be an array');
    assert.equal(listData.beneficiaries.some(b => b.id === beneficiaryId), true, 'Beneficiary list must contain the updated beneficiary');

    // 8. Delete / Deactivate Beneficiary: DELETE /api/beneficiaries/{id}
    const delRes = await fetch(`${baseUrl}/beneficiaries/${beneficiaryId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    assert.equal(delRes.status, 200, 'Delete beneficiary must return 200');
    const delData = await delRes.json();
    assert.equal(delData.success, true);

    // 9. Verify Active Beneficiaries list excludes soft-deleted beneficiary
    const listAfterRes = await fetch(`${baseUrl}/beneficiaries`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    const listAfterData = await listAfterRes.json();
    assert.equal(listAfterData.beneficiaries.some(b => b.id === beneficiaryId), false, 'Active beneficiaries list must exclude soft-deleted beneficiary');
  } finally {
    await app.close();
    await pool.end();
  }
});
