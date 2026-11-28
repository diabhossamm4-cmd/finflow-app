import test from 'node:test';
import assert from 'node:assert/strict';
import { queryClient, QUERY_KEYS } from '../src/config/query-client.js';

test('QueryClient: Critical Financial Safety Invariant - Mutations NEVER retry automatically', () => {
  const defaultMutationOptions = queryClient.getDefaultOptions().mutations;

  // Financial safety requirement:
  // If a transfer or exchange POST drops connection mid-flight, automatic retry
  // could cause double-spending or duplicate debiting if idempotency is misconfigured.
  assert.equal(
    defaultMutationOptions?.retry,
    false,
    'CRITICAL: TanStack Query mutations MUST have retry=false to protect financial operations'
  );
});

test('QueryClient: Queries retry policy handles 4xx client errors without infinite loops', () => {
  const defaultQueryOptions = queryClient.getDefaultOptions().queries;
  const retryFn = defaultQueryOptions?.retry;

  assert.equal(typeof retryFn, 'function');

  // Should NOT retry 400, 401, 403, 404, 422
  assert.equal(retryFn(0, { statusCode: 400 }), false);
  assert.equal(retryFn(0, { statusCode: 401 }), false);
  assert.equal(retryFn(0, { statusCode: 404 }), false);
  assert.equal(retryFn(0, { statusCode: 422 }), false);

  // Should retry 500 / network error up to 2 times
  assert.equal(retryFn(0, { statusCode: 500 }), true);
  assert.equal(retryFn(1, { statusCode: 500 }), true);
  assert.equal(retryFn(2, { statusCode: 500 }), false);
});

test('QueryClient: Query keys are properly namespaced', () => {
  assert.deepEqual(QUERY_KEYS.wallet, ['wallet']);
  assert.deepEqual(QUERY_KEYS.exchangeRates, ['exchange', 'rates']);
  assert.deepEqual(QUERY_KEYS.beneficiaries, ['beneficiaries']);
  assert.deepEqual(QUERY_KEYS.transfers, ['transfers']);
  assert.deepEqual(QUERY_KEYS.kycStatus, ['kyc', 'status']);
});
