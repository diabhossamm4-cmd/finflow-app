import test from 'node:test';
import assert from 'node:assert/strict';
import { TransferApi } from '../src/services/api/transfer.api.js';
import { apiClient } from '../src/services/api/client.js';

test('Transfer API 1: executeTransfer calls POST /api/transfers with Idempotency-Key and payload', async () => {
  const originalPost = apiClient.post;
  let interceptedUrl = '';
  let interceptedBody = null;
  let interceptedHeaders = null;

  apiClient.post = async (url, body, config) => {
    interceptedUrl = url;
    interceptedBody = body;
    interceptedHeaders = config?.headers;
    return {
      data: {
        success: true,
        transfer: {
          id: 'tx-001',
          transfer_id: 'tx-001',
          userId: 'user-001',
          beneficiaryId: body.beneficiaryId,
          beneficiaryName: 'Jane Doe Bank',
          currency: body.currency,
          sourceCurrency: body.currency,
          targetCurrency: body.currency,
          amountCents: body.amountCents,
          amount_cents: Number(body.amountCents),
          feeCents: '50',
          fee_cents: 50,
          targetAmountCents: body.amountCents,
          target_amount_cents: Number(body.amountCents),
          exchangeRate: '1.000000',
          exchange_rate: 1,
          status: 'COMPLETED',
          reference: body.reference || null,
          idempotencyKey: 'idem-key-1234',
          createdAt: '2026-11-22T21:00:00.000Z',
          updatedAt: '2026-11-22T21:00:00.000Z'
        },
        balances: [
          { currency: 'USD', amount_cents: 9949, amountCents: '9949' },
          { currency: 'EUR', amount_cents: 0, amountCents: '0' }
        ]
      }
    };
  };

  try {
    const res = await TransferApi.executeTransfer(
      {
        beneficiaryId: 'ben-001',
        currency: 'USD',
        amountCents: '1000',
        pin: '1234',
        reference: 'Test Transfer'
      },
      'idem-key-1234'
    );

    assert.equal(interceptedUrl, '/api/transfers');
    assert.equal(interceptedHeaders?.['Idempotency-Key'], 'idem-key-1234');
    assert.equal(interceptedBody.beneficiaryId, 'ben-001');
    assert.equal(interceptedBody.pin, '1234');
    assert.equal(res.success, true);
    assert.equal(res.transfer.id, 'tx-001');
    assert.equal(res.transfer.feeCents, '50');
    assert.equal(res.transfer.status, 'COMPLETED');
    assert.equal(res.balances[0].amountCents, '9949');
  } finally {
    apiClient.post = originalPost;
  }
});

test('Transfer API 2: executeTransfer throws when idempotencyKey is missing', async () => {
  try {
    await TransferApi.executeTransfer(
      { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '1000', pin: '1234' },
      ''
    );
    assert.fail('Should have thrown on missing idempotency key');
  } catch (err) {
    assert.ok(err.message.includes('Idempotency-Key is required'));
  }
});

test('Transfer API 3: executeTransfer normalizes 401 Invalid Security PIN error', async () => {
  const originalPost = apiClient.post;

  apiClient.post = async () => {
    const error = new Error('Request failed with status code 401');
    error.isAxiosError = true;
    error.response = {
      status: 401,
      data: {
        statusCode: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'UNAUTHORIZED: Invalid security PIN'
      }
    };
    throw error;
  };

  try {
    await TransferApi.executeTransfer(
      { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '1000', pin: '9999' },
      'idem-key-test'
    );
    assert.fail('Should have thrown 401');
  } catch (err) {
    assert.equal(err.statusCode, 401);
    assert.ok(err.message.includes('Invalid security PIN'));
  } finally {
    apiClient.post = originalPost;
  }
});

test('Transfer API 4: executeTransfer normalizes 422 INSUFFICIENT_FUNDS error', async () => {
  const originalPost = apiClient.post;

  apiClient.post = async () => {
    const error = new Error('Request failed with status code 422');
    error.isAxiosError = true;
    error.response = {
      status: 422,
      data: {
        statusCode: 422,
        code: 'INSUFFICIENT_FUNDS',
        errorCode: 'INSUFFICIENT_FUNDS',
        message: 'Insufficient funds to execute financial operation'
      }
    };
    throw error;
  };

  try {
    await TransferApi.executeTransfer(
      { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '999999999', pin: '1234' },
      'idem-key-test'
    );
    assert.fail('Should have thrown 422');
  } catch (err) {
    assert.equal(err.statusCode, 422);
    assert.equal(err.code, 'INSUFFICIENT_FUNDS');
  } finally {
    apiClient.post = originalPost;
  }
});

test('Transfer API 5: executeTransfer normalizes 422 KYC_LIMIT_EXCEEDED with details payload', async () => {
  const originalPost = apiClient.post;

  apiClient.post = async () => {
    const error = new Error('Request failed with status code 422');
    error.isAxiosError = true;
    error.response = {
      status: 422,
      data: {
        statusCode: 422,
        code: 'KYC_LIMIT_EXCEEDED',
        errorCode: 'KYC_LIMIT_EXCEEDED',
        message: 'KYC_LIMIT_EXCEEDED: Transaction of 500.00 USD would exceed your 24-hour daily limit',
        details: {
          tier: 'VERIFIED',
          currency: 'USD',
          limitCents: '1000000',
          currentUsageCents: '999999',
          requestedCents: '50000',
          remainingCents: '1',
          limitType: 'DAILY'
        }
      }
    };
    throw error;
  };

  try {
    await TransferApi.executeTransfer(
      { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '50000', pin: '1234' },
      'idem-key-test'
    );
    assert.fail('Should have thrown 422');
  } catch (err) {
    assert.equal(err.statusCode, 422);
    assert.equal(err.code, 'KYC_LIMIT_EXCEEDED');
    assert.equal(err.details?.remainingCents, '1');
    assert.equal(err.details?.limitType, 'DAILY');
  } finally {
    apiClient.post = originalPost;
  }
});

test('Transfer API 6: executeTransfer normalizes 409 CONFLICT idempotency error', async () => {
  const originalPost = apiClient.post;

  apiClient.post = async () => {
    const error = new Error('Request failed with status code 409');
    error.isAxiosError = true;
    error.response = {
      status: 409,
      data: {
        statusCode: 409,
        errorCode: 'CONFLICT',
        message: 'CONFLICT: Idempotency key was already used with a different request payload'
      }
    };
    throw error;
  };

  try {
    await TransferApi.executeTransfer(
      { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '1000', pin: '1234' },
      'idem-key-conflict'
    );
    assert.fail('Should have thrown 409');
  } catch (err) {
    assert.equal(err.statusCode, 409);
    assert.ok(err.message.includes('Idempotency key was already used'));
  } finally {
    apiClient.post = originalPost;
  }
});

test('Transfer API 7: listTransfers calls GET /api/transfers with limit and offset query params', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';
  let interceptedParams = null;

  apiClient.get = async (url, config) => {
    interceptedUrl = url;
    interceptedParams = config?.params;
    return {
      data: {
        transfers: [
          {
            id: 'tx-history-001',
            beneficiaryName: 'Jane Doe',
            amountCents: '5000',
            feeCents: '50',
            currency: 'USD',
            status: 'COMPLETED',
            createdAt: '2026-11-22T20:00:00.000Z'
          }
        ]
      }
    };
  };

  try {
    const res = await TransferApi.listTransfers({ limit: 20, offset: 40 });
    assert.equal(interceptedUrl, '/api/transfers');
    assert.equal(interceptedParams.limit, 20);
    assert.equal(interceptedParams.offset, 40);
    assert.equal(res.transfers.length, 1);
    assert.equal(res.transfers[0].id, 'tx-history-001');
  } finally {
    apiClient.get = originalGet;
  }
});
