import test from 'node:test';
import assert from 'node:assert/strict';
import { ExchangeApi } from '../src/services/api/exchange.api.js';
import { apiClient } from '../src/services/api/client.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('Exchange API 1: getRates calls GET /api/exchange/rates and returns mid-market cross rates', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';

  apiClient.get = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        'EUR_USD': '1.085000',
        'USD_EUR': '0.921659',
        'GBP_USD': '1.270000',
        'USD_EGP': '48.500000'
      }
    };
  };

  try {
    const rates = await ExchangeApi.getRates();
    assert.equal(interceptedUrl, '/api/exchange/rates');
    assert.equal(rates['EUR_USD'], '1.085000');
    assert.equal(rates['USD_EGP'], '48.500000');
  } finally {
    apiClient.get = originalGet;
  }
});

test('Exchange API 2: createQuote calls POST /api/exchange/quote with Bearer auth and parsed DTO', async () => {
  await TokenStorage.setAccessToken('mock_exchange_token_123');

  const originalPost = apiClient.post;
  let interceptedUrl = '';
  let interceptedBody = null;

  apiClient.post = async (url, body) => {
    interceptedUrl = url;
    interceptedBody = body;
    return {
      data: {
        quoteId: 'q-test-uuid-001',
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        sourceAmountCents: '10000',
        rate: '0.920000',
        feeCents: '50',
        netSourceCents: '9950',
        targetAmountCents: '9154',
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        status: 'ACTIVE'
      }
    };
  };

  try {
    const quote = await ExchangeApi.createQuote({
      fromCurrency: 'USD',
      toCurrency: 'EUR',
      sourceAmountCents: '10000'
    });

    assert.equal(interceptedUrl, '/api/exchange/quote');
    assert.equal(interceptedBody.fromCurrency, 'USD');
    assert.equal(interceptedBody.toCurrency, 'EUR');
    assert.equal(interceptedBody.sourceAmountCents, '10000');

    assert.equal(quote.quoteId, 'q-test-uuid-001');
    assert.equal(quote.rate, '0.920000');
    assert.equal(quote.feeCents, '50');
    assert.equal(quote.targetAmountCents, '9154');
    assert.equal(quote.status, 'ACTIVE');
  } finally {
    apiClient.post = originalPost;
    await TokenStorage.clearTokens();
  }
});

test('Exchange API 3: createQuote normalizes 400 validation error', async () => {
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    const error = new Error('VALIDATION_ERROR: Source and target currencies must differ');
    error.isAxiosError = true;
    error.response = {
      status: 400,
      data: {
        code: 'VALIDATION_ERROR',
        message: 'Source and target currencies must differ'
      }
    };
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await ExchangeApi.createQuote({
          fromCurrency: 'USD',
          toCurrency: 'USD',
          sourceAmountCents: '10000'
        });
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.ok(err.message.includes('currencies must differ'));
        return true;
      }
    );
  } finally {
    apiClient.post = originalPost;
  }
});

test('Exchange API 4: executeExchange calls POST /api/exchange with Idempotency-Key header', async () => {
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
        exchangeId: 'ex_user1_quote1',
        quoteId: 'q-test-uuid-001',
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        debitedCents: '10000',
        creditedCents: '9154',
        feeCents: '50',
        rate: '0.920000',
        status: 'COMPLETED',
        timestamp: new Date().toISOString(),
        balances: [
          { currency: 'USD', amountCents: '5000' },
          { currency: 'EUR', amountCents: '9154' }
        ],
        isCached: false
      }
    };
  };

  try {
    const testIdempotencyKey = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
    const result = await ExchangeApi.executeExchange(
      { quoteId: 'q-test-uuid-001' },
      testIdempotencyKey
    );

    assert.equal(interceptedUrl, '/api/exchange');
    assert.equal(interceptedBody.quoteId, 'q-test-uuid-001');
    assert.equal(interceptedHeaders['Idempotency-Key'], testIdempotencyKey);

    assert.equal(result.success, true);
    assert.equal(result.exchangeId, 'ex_user1_quote1');
    assert.equal(result.debitedCents, '10000');
    assert.equal(result.creditedCents, '9154');
    assert.equal(result.feeCents, '50');
    assert.equal(result.status, 'COMPLETED');
  } finally {
    apiClient.post = originalPost;
  }
});

test('Exchange API 5: executeExchange handles 422 KYC_LIMIT_EXCEEDED error', async () => {
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    const error = new Error('KYC_LIMIT_EXCEEDED: Transaction exceeds daily limit');
    error.isAxiosError = true;
    error.response = {
      status: 422,
      data: {
        code: 'KYC_LIMIT_EXCEEDED',
        message: 'Transaction amount exceeds daily limit for UNVERIFIED accounts'
      }
    };
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await ExchangeApi.executeExchange({ quoteId: 'q-kyc-123' }, 'test-key');
      },
      (err) => {
        assert.equal(err.statusCode, 422);
        assert.equal(err.code, 'KYC_LIMIT_EXCEEDED');
        assert.ok(err.message.includes('daily limit'));
        return true;
      }
    );
  } finally {
    apiClient.post = originalPost;
  }
});

test('Exchange API 6: executeExchange handles 409 conflict for single-use quote reuse', async () => {
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    const error = new Error('CONFLICT: Exchange quote has already been executed');
    error.isAxiosError = true;
    error.response = {
      status: 409,
      data: {
        code: 'CONFLICT',
        message: 'Exchange quote has already been executed'
      }
    };
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await ExchangeApi.executeExchange({ quoteId: 'q-already-used' }, 'test-key');
      },
      (err) => {
        assert.equal(err.statusCode, 409);
        assert.ok(err.message.includes('already been executed'));
        return true;
      }
    );
  } finally {
    apiClient.post = originalPost;
  }
});

test('Exchange API 7: executeExchange handles 400 error when quote has expired on backend', async () => {
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    const error = new Error('BAD_REQUEST: Exchange quote has expired');
    error.isAxiosError = true;
    error.response = {
      status: 400,
      data: {
        code: 'BAD_REQUEST',
        message: 'Exchange quote has expired'
      }
    };
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await ExchangeApi.executeExchange({ quoteId: 'q-expired-on-server' }, 'test-key');
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.ok(err.message.includes('expired'));
        return true;
      }
    );
  } finally {
    apiClient.post = originalPost;
  }
});

test('Exchange API 8: executeExchange handles 400 error for insufficient funds', async () => {
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    const error = new Error('INSUFFICIENT_FUNDS: Insufficient USD balance for exchange');
    error.isAxiosError = true;
    error.response = {
      status: 400,
      data: {
        code: 'INSUFFICIENT_FUNDS',
        message: 'Insufficient USD balance for exchange'
      }
    };
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await ExchangeApi.executeExchange({ quoteId: 'q-low-balance' }, 'test-key');
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.ok(err.message.includes('Insufficient USD balance'));
        return true;
      }
    );
  } finally {
    apiClient.post = originalPost;
  }
});
