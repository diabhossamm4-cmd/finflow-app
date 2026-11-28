import test from 'node:test';
import assert from 'node:assert/strict';
import { KycApi } from '../src/services/api/kyc.api.js';
import { apiClient } from '../src/services/api/client.js';
import { normalizeApiError } from '../src/utils/error-mapping.js';
import { queryClient, QUERY_KEYS } from '../src/config/query-client.js';

test('KYC API 1: getStatus calls GET /api/kyc/status and returns typed response with 4 currency limits', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';

  apiClient.get = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        status: 'NOT_STARTED',
        kyc_status: 'NOT_STARTED',
        kycStatus: 'NOT_STARTED',
        tier: 'UNVERIFIED',
        documentType: null,
        documentRefMasked: null,
        limits: {
          USD: {
            currency: 'USD',
            perTransactionLimitCents: '50000',
            dailyLimitCents: '100000',
            monthlyLimitCents: '500000',
            currentDailyUsageCents: '0',
            currentMonthlyUsageCents: '0',
            remainingDailyCents: '100000',
            remainingMonthlyCents: '500000',
            formattedPerTransactionLimit: '$500.00',
            formattedDailyLimit: '$1,000.00',
            formattedMonthlyLimit: '$5,000.00',
            formattedRemainingDaily: '$1,000.00',
            formattedRemainingMonthly: '$5,000.00'
          },
          EUR: {
            currency: 'EUR',
            perTransactionLimitCents: '50000',
            dailyLimitCents: '100000',
            monthlyLimitCents: '500000',
            currentDailyUsageCents: '0',
            currentMonthlyUsageCents: '0',
            remainingDailyCents: '100000',
            remainingMonthlyCents: '500000',
            formattedPerTransactionLimit: '€500.00',
            formattedDailyLimit: '€1,000.00',
            formattedMonthlyLimit: '€5,000.00',
            formattedRemainingDaily: '€1,000.00',
            formattedRemainingMonthly: '€5,000.00'
          },
          GBP: {
            currency: 'GBP',
            perTransactionLimitCents: '50000',
            dailyLimitCents: '100000',
            monthlyLimitCents: '500000',
            currentDailyUsageCents: '0',
            currentMonthlyUsageCents: '0',
            remainingDailyCents: '100000',
            remainingMonthlyCents: '500000',
            formattedPerTransactionLimit: '£500.00',
            formattedDailyLimit: '£1,000.00',
            formattedMonthlyLimit: '£5,000.00',
            formattedRemainingDaily: '£1,000.00',
            formattedRemainingMonthly: '£5,000.00'
          },
          EGP: {
            currency: 'EGP',
            perTransactionLimitCents: '2500000',
            dailyLimitCents: '5000000',
            monthlyLimitCents: '25000000',
            currentDailyUsageCents: '0',
            currentMonthlyUsageCents: '0',
            remainingDailyCents: '5000000',
            remainingMonthlyCents: '25000000',
            formattedPerTransactionLimit: '25,000.00 EGP',
            formattedDailyLimit: '50,000.00 EGP',
            formattedMonthlyLimit: '250,000.00 EGP',
            formattedRemainingDaily: '50,000.00 EGP',
            formattedRemainingMonthly: '250,000.00 EGP'
          }
        }
      }
    };
  };

  try {
    const data = await KycApi.getStatus();
    assert.equal(interceptedUrl, '/api/kyc/status');
    assert.equal(data.status, 'NOT_STARTED');
    assert.equal(data.tier, 'UNVERIFIED');
    assert.equal(data.documentType, null);
    assert.ok(data.limits.USD, 'USD limits must be defined');
    assert.equal(data.limits.USD.perTransactionLimitCents, '50000');
    assert.equal(data.limits.EUR.dailyLimitCents, '100000');
  } finally {
    apiClient.get = originalGet;
  }
});

test('KYC API 2: getStatus normalizes 401 Unauthorized using normalizeApiError', async () => {
  const originalGet = apiClient.get;

  apiClient.get = async () => {
    const err = new Error('Request failed with status code 401');
    err.isAxiosError = true;
    err.response = {
      status: 401,
      data: {
        statusCode: 401,
        message: 'UNAUTHORIZED: Authentication required',
        error: 'Unauthorized'
      }
    };
    throw err;
  };

  try {
    await KycApi.getStatus();
    assert.fail('Expected 401 error');
  } catch (err) {
    const normalized = normalizeApiError(err);
    assert.equal(normalized.statusCode, 401);
    assert.ok(normalized.message.includes('UNAUTHORIZED'));
  } finally {
    apiClient.get = originalGet;
  }
});

test('KYC API 3: submitKyc calls POST /api/kyc/submit with documentType and documentNumber', async () => {
  const originalPost = apiClient.post;
  let interceptedUrl = '';
  let interceptedBody = null;

  apiClient.post = async (url, body) => {
    interceptedUrl = url;
    interceptedBody = body;
    return {
      data: {
        status: 'VERIFIED',
        kyc_status: 'VERIFIED',
        kycStatus: 'VERIFIED',
        tier: 'VERIFIED',
        message: 'Simulated KYC verification approved',
        documentType: 'PASSPORT',
        updatedAt: '2026-11-23T00:00:00.000Z'
      }
    };
  };

  try {
    const response = await KycApi.submitKyc({
      documentType: 'PASSPORT',
      documentNumber: '  P987654321  '
    });

    assert.equal(interceptedUrl, '/api/kyc/submit');
    assert.deepEqual(interceptedBody, {
      documentType: 'PASSPORT',
      documentNumber: 'P987654321'
    });
    assert.equal(response.status, 'VERIFIED');
    assert.equal(response.tier, 'VERIFIED');
  } finally {
    apiClient.post = originalPost;
  }
});

test('KYC API 4: submitKyc does NOT send Idempotency-Key header (verified backend contract)', async () => {
  const originalPost = apiClient.post;
  let interceptedHeaders = null;

  apiClient.post = async (url, body, config) => {
    interceptedHeaders = config?.headers || {};
    return {
      data: {
        status: 'VERIFIED',
        tier: 'VERIFIED',
        message: 'Simulated KYC verification approved',
        documentType: 'NATIONAL_ID'
      }
    };
  };

  try {
    await KycApi.submitKyc({
      documentType: 'NATIONAL_ID',
      documentNumber: 'ID-12345678'
    });

    assert.equal(interceptedHeaders?.['Idempotency-Key'], undefined);
    assert.equal(interceptedHeaders?.['idempotency-key'], undefined);
  } finally {
    apiClient.post = originalPost;
  }
});

test('KYC API 5: submitKyc normalizes 400 validation error (e.g. invalid documentType or invalid length)', async () => {
  const originalPost = apiClient.post;

  apiClient.post = async () => {
    const err = new Error('Request failed with status code 400');
    err.isAxiosError = true;
    err.response = {
      status: 400,
      data: {
        statusCode: 400,
        message: 'VALIDATION_ERROR: documentNumber length must be between 4 and 50 characters',
        error: 'Bad Request'
      }
    };
    throw err;
  };

  try {
    await KycApi.submitKyc({
      documentType: 'PASSPORT',
      documentNumber: '12'
    });
    assert.fail('Expected 400 error');
  } catch (err) {
    const normalized = normalizeApiError(err);
    assert.equal(normalized.statusCode, 400);
    assert.ok(normalized.message.includes('4 and 50 characters'));
  } finally {
    apiClient.post = originalPost;
  }
});

test('KYC API 6: Mutation invalidates QUERY_KEYS.kycStatus on TanStack Query client', async () => {
  let invalidatedKey = null;
  const originalInvalidate = queryClient.invalidateQueries;

  queryClient.invalidateQueries = async (options) => {
    invalidatedKey = options.queryKey;
    return Promise.resolve();
  };

  try {
    // Import queryInvalidators
    const { queryInvalidators } = await import('../src/config/query-client.js');
    await queryInvalidators.invalidateKyc();

    assert.deepEqual(invalidatedKey, QUERY_KEYS.kycStatus);
  } finally {
    queryClient.invalidateQueries = originalInvalidate;
  }
});
