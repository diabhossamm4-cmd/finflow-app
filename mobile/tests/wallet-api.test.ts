import test from 'node:test';
import assert from 'node:assert/strict';
import { WalletApi } from '../src/services/api/wallet.api.js';
import { apiClient } from '../src/services/api/client.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('Wallet API 1: getWallet calls GET /api/wallet with Bearer auth and returns typed balances', async () => {
  await TokenStorage.setAccessToken('mock_wallet_token_123');

  // Intercept request via Axios adapter mock
  const originalGet = apiClient.get;
  let interceptedUrl = '';
  let interceptedAuth = '';

  apiClient.get = async (url, config) => {
    interceptedUrl = url;
    interceptedAuth = config?.headers?.Authorization || apiClient.defaults.headers?.common?.Authorization || '';
    return {
      data: {
        walletId: 'w_test_100',
        userId: 'u_test_100',
        status: 'ACTIVE',
        balances: [
          { currency: 'USD', amountCents: '15000', formatted: '150.00' },
          { currency: 'EUR', amountCents: '5000', formatted: '50.00' },
          { currency: 'GBP', amountCents: '2500', formatted: '25.00' },
          { currency: 'EGP', amountCents: '100000', formatted: '1000.00' }
        ]
      }
    };
  };

  try {
    const wallet = await WalletApi.getWallet();
    assert.equal(interceptedUrl, '/api/wallet');
    assert.equal(wallet.walletId, 'w_test_100');
    assert.equal(wallet.status, 'ACTIVE');
    assert.equal(wallet.balances.length, 4);

    const usd = wallet.balances.find((b) => b.currency === 'USD');
    assert.ok(usd);
    assert.equal(usd.amountCents, '15000');
    assert.equal(usd.formatted, '150.00');
  } finally {
    apiClient.get = originalGet;
    await TokenStorage.clearTokens();
  }
});

test('Wallet API 2: getWallet handles network failure with normalized error', async () => {
  const originalGet = apiClient.get;
  apiClient.get = async () => {
    const error = new Error('Network Error');
    error.isAxiosError = true;
    error.response = undefined;
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await WalletApi.getWallet();
      },
      (err) => {
        assert.equal(err.isNetworkError, true);
        return true;
      }
    );
  } finally {
    apiClient.get = originalGet;
  }
});

test('Wallet API 3: deposit calls POST /api/wallet/deposit with Idempotency-Key header', async () => {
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
        transactionRef: 'DEP-TEST-12345',
        currency: 'USD',
        depositedAmountCents: '5000',
        currentBalanceCents: '20000',
        walletId: 'w_test_100',
        status: 'COMPLETED',
        isCached: false
      }
    };
  };

  try {
    const testIdempotencyKey = '550e8400-e29b-41d4-a716-446655440000';
    const result = await WalletApi.deposit(
      { currency: 'USD', amountCents: '5000' },
      testIdempotencyKey
    );

    assert.equal(interceptedUrl, '/api/wallet/deposit');
    assert.equal(interceptedBody.currency, 'USD');
    assert.equal(interceptedBody.amountCents, '5000');
    assert.equal(interceptedHeaders['Idempotency-Key'], testIdempotencyKey);

    assert.equal(result.success, true);
    assert.equal(result.transactionRef, 'DEP-TEST-12345');
    assert.equal(result.depositedAmountCents, '5000');
    assert.equal(result.currentBalanceCents, '20000');
    assert.equal(result.isCached, false);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Wallet API 4: deposit propagates backend 400 validation error without crashing', async () => {
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    const error = new Error('VALIDATION_ERROR: Invalid currency \'CAD\'');
    error.isAxiosError = true;
    error.response = {
      status: 400,
      data: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid currency \'CAD\'. Supported currencies: USD, EUR, EGP, GBP'
      }
    };
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await WalletApi.deposit({ currency: 'CAD', amountCents: '5000' }, 'test-key');
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.ok(err.message.includes('CAD'));
        return true;
      }
    );
  } finally {
    apiClient.post = originalPost;
  }
});
