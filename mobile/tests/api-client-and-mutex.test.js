import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiError } from '../src/utils/error-mapping.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('Error Normalization: Normalizes network connection failure into typed AppError', () => {
  const fakeNetworkError = {
    isAxiosError: true,
    message: 'Network Error',
    response: undefined
  };

  const appErr = normalizeApiError(fakeNetworkError);
  assert.equal(appErr.statusCode, 0);
  assert.equal(appErr.code, 'NETWORK_ERROR');
  assert.equal(appErr.isNetworkError, true);
  assert.ok(appErr.message.includes('internet connection'));
});

test('Error Normalization: Normalizes backend HTTP 422 KYC_LIMIT_EXCEEDED response', () => {
  const fake422Error = {
    isAxiosError: true,
    message: 'Request failed with status code 422',
    response: {
      status: 422,
      data: {
        code: 'KYC_LIMIT_EXCEEDED',
        message: 'Transaction would exceed your daily limit of 1000.00 USD',
        details: {
          limitCents: '100000',
          remainingCents: '20000'
        }
      }
    }
  };

  const appErr = normalizeApiError(fake422Error);
  assert.equal(appErr.statusCode, 422);
  assert.equal(appErr.code, 'KYC_LIMIT_EXCEEDED');
  assert.equal(appErr.message, 'Transaction would exceed your daily limit of 1000.00 USD');
  assert.equal(appErr.details?.remainingCents, '20000');
  assert.equal(appErr.isNetworkError, false);
});

test('Error Normalization: Normalizes standard Error and primitive exceptions', () => {
  const standardErr = new Error('Client calculation fault');
  const appErr1 = normalizeApiError(standardErr);
  assert.equal(appErr1.statusCode, 500);
  assert.equal(appErr1.code, 'CLIENT_ERROR');
  assert.equal(appErr1.message, 'Client calculation fault');

  const stringErr = 'Unexpected fatal string';
  const appErr2 = normalizeApiError(stringErr);
  assert.equal(appErr2.statusCode, 500);
  assert.equal(appErr2.code, 'UNKNOWN_ERROR');
});
