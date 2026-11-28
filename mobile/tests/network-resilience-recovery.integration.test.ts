import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useExecuteTransferMutation } from '../src/hooks/use-transfers.ts';
import { useDepositMutation } from '../src/hooks/use-wallet.ts';
import { useExecuteExchangeMutation } from '../src/hooks/use-exchange.ts';
import {
  FinancialRecoveryStorage,
  FINFLOW_RECOVERY_KEY
} from '../src/services/storage/financial-recovery-storage.ts';
import { NetworkConnectivity } from '../src/services/network/network-connectivity.ts';
import { RecoveryCoordinator } from '../src/services/recovery/recovery-coordinator.ts';
import { apiClient } from '../src/services/api/client.ts';
import { NetworkOfflineError, FinancialLockError } from '../src/utils/financial-errors.ts';

class MockSecureStore {
  constructor() {
    this.storage = new Map();
  }

  async getItemAsync(key) {
    return this.storage.get(key) || null;
  }

  async setItemAsync(key, value) {
    this.storage.set(key, value);
  }

  async deleteItemAsync(key) {
    this.storage.delete(key);
  }

  clear() {
    this.storage.clear();
  }
}

function extractHook(hookFn) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, networkMode: 'always' },
      mutations: { retry: false, networkMode: 'always' }
    }
  });

  let hookResult;
  function TestHarness() {
    hookResult = hookFn();
    return React.createElement('div', null, 'harness');
  }

  ReactDOMServer.renderToString(
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(TestHarness)
    )
  );

  return { mutation: hookResult, queryClient };
}

test('Resilience 1: Offline Transfer fails pre-dispatch without HTTP call or persistence', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  NetworkConnectivity.setNetworkStatusForTesting('offline');

  let httpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    httpCalls++;
    return { data: { success: true } };
  };

  try {
    const { mutation } = extractHook(useExecuteTransferMutation);
    await assert.rejects(
      async () => {
        await mutation.mutateAsync({
          dto: {
            beneficiaryId: 'ben-off-1',
            currency: 'USD',
            amountCents: '1000',
            pin: '1234'
          },
          idempotencyKey: 'key-off-tx'
        });
      },
      (err) => err instanceof NetworkOfflineError || err.code === 'NETWORK_OFFLINE'
    );

    assert.equal(httpCalls, 0, 'No HTTP request should be sent when offline');
    assert.equal(mockStore.storage.size, 0, 'No recovery record should be persisted pre-dispatch');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock should remain free');
  } finally {
    apiClient.post = originalPost;
    NetworkConnectivity.resetForTesting();
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Resilience 2: Offline Deposit fails pre-dispatch without HTTP call or persistence', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  NetworkConnectivity.setNetworkStatusForTesting('offline');

  let httpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    httpCalls++;
    return { data: { success: true } };
  };

  try {
    const { mutation } = extractHook(useDepositMutation);
    await assert.rejects(
      async () => {
        await mutation.mutateAsync({
          dto: { currency: 'USD', amountCents: '5000' },
          idempotencyKey: 'key-off-dep'
        });
      },
      (err) => err instanceof NetworkOfflineError || err.code === 'NETWORK_OFFLINE'
    );

    assert.equal(httpCalls, 0, 'No HTTP deposit request should be sent when offline');
    assert.equal(mockStore.storage.size, 0, 'No record persisted pre-dispatch');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock should remain free');
  } finally {
    apiClient.post = originalPost;
    NetworkConnectivity.resetForTesting();
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Resilience 3: Offline Exchange fails pre-dispatch without HTTP call or persistence', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  NetworkConnectivity.setNetworkStatusForTesting('offline');

  let httpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    httpCalls++;
    return { data: { success: true } };
  };

  try {
    const { mutation } = extractHook(useExecuteExchangeMutation);
    await assert.rejects(
      async () => {
        await mutation.mutateAsync({
          dto: { quoteId: 'quote-off-1' },
          idempotencyKey: 'key-off-fx'
        });
      },
      (err) => err instanceof NetworkOfflineError || err.code === 'NETWORK_OFFLINE'
    );

    assert.equal(httpCalls, 0, 'No HTTP exchange request should be sent when offline');
    assert.equal(mockStore.storage.size, 0, 'No record persisted pre-dispatch');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock should remain free');
  } finally {
    apiClient.post = originalPost;
    NetworkConnectivity.resetForTesting();
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Resilience 4: Timeout after dispatch retains recovery record and original idempotency key', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const originalPost = apiClient.post;
  const testIdempotencyKey = 'idem-timeout-123';

  apiClient.post = async () => {
    const timeoutErr = new Error('timeout of 15000ms exceeded');
    timeoutErr.code = 'ECONNABORTED';
    timeoutErr.isAxiosError = true;
    timeoutErr.response = undefined;
    throw timeoutErr;
  };

  try {
    const { mutation } = extractHook(useExecuteExchangeMutation);
    await assert.rejects(
      async () => {
        await mutation.mutateAsync({
          dto: { quoteId: 'quote-timeout-test' },
          idempotencyKey: testIdempotencyKey
        });
      }
    );

    // Timeout must be treated as UNKNOWN OUTCOME -> record retained
    const rawStored = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
    assert.ok(rawStored, 'Record must be retained in SecureStore after timeout');
    const parsed = JSON.parse(rawStored);
    assert.equal(parsed.idempotencyKey, testIdempotencyKey, 'Must retain exact original idempotency key');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Financial lock must remain active');
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Resilience 5: Network failure after dispatch retains record without replacement key', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const originalPost = apiClient.post;
  const originalKey = 'idem-network-drop-456';

  apiClient.post = async () => {
    const netErr = new Error('Network Error: Socket closed abruptly');
    netErr.isAxiosError = true;
    netErr.response = undefined;
    throw netErr;
  };

  try {
    const { mutation } = extractHook(useExecuteTransferMutation);
    await assert.rejects(
      async () => {
        await mutation.mutateAsync({
          dto: { beneficiaryId: 'ben-net-1', currency: 'USD', amountCents: '2000', pin: '1111' },
          idempotencyKey: originalKey
        });
      }
    );

    const rawStored = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
    assert.ok(rawStored);
    const parsed = JSON.parse(rawStored);
    assert.equal(parsed.idempotencyKey, originalKey, 'Must retain the exact original key');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Resilience 6: Recovery while offline pauses retry without HTTP call and retains record', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  RecoveryCoordinator.resetForTesting();
  const mockStore = new MockSecureStore();

  const pendingRecord = {
    schemaVersion: 1,
    operationId: 'op-offline-rec',
    type: 'EXCHANGE',
    idempotencyKey: 'idem-offline-rec-key',
    payload: { quoteId: 'quote-off-rec-1' },
    dispatchedAt: Date.now() - 30000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingRecord));
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  NetworkConnectivity.setNetworkStatusForTesting('offline');

  let httpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    httpCalls++;
    return { data: { success: true } };
  };

  try {
    const result = await RecoveryCoordinator.triggerRecovery('MANUAL_ATTEMPT');
    assert.equal(result, null, 'Coordinator must abort recovery when offline');
    assert.equal(httpCalls, 0, 'No HTTP request should be made while offline');

    const raw = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
    assert.ok(raw, 'Recovery record must remain safely in SecureStore');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Lock must remain active');
  } finally {
    apiClient.post = originalPost;
    NetworkConnectivity.resetForTesting();
    FinancialRecoveryStorage.resetForTesting();
    RecoveryCoordinator.resetForTesting();
  }
});

test('Resilience 7: Recovery after online transition performs single-flight retry with same idempotency key', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  RecoveryCoordinator.resetForTesting();
  const mockStore = new MockSecureStore();

  const originalKey = 'idem-recov-online-777';
  const pendingRecord = {
    schemaVersion: 1,
    operationId: 'op-online-rec-7',
    type: 'EXCHANGE',
    idempotencyKey: originalKey,
    payload: { quoteId: 'quote-online-rec-7' },
    dispatchedAt: Date.now() - 60000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingRecord));
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  NetworkConnectivity.setNetworkStatusForTesting('offline');
  RecoveryCoordinator.initialize();

  let capturedUrl = '';
  let capturedHeaderKey = '';
  let httpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async (url, data, config) => {
    httpCalls++;
    capturedUrl = url;
    capturedHeaderKey = config?.headers?.['Idempotency-Key'];
    return {
      data: {
        success: true,
        quoteId: 'quote-online-rec-7'
      }
    };
  };

  try {
    // Transition to online and await coordinator completion via subscription
    let settledResult = null;
    const recoveryPromise = new Promise((resolve) => {
      RecoveryCoordinator.subscribe((res) => {
        settledResult = res;
        resolve(res);
      });
    });

    // Trigger online status transition
    NetworkConnectivity.setNetworkStatusForTesting('online');
    await recoveryPromise;

    assert.equal(httpCalls, 1, 'Exactly one recovery retry should be dispatched');
    assert.equal(capturedUrl, '/api/exchange');
    assert.equal(capturedHeaderKey, originalKey, 'Recovery retry MUST use the exact persisted idempotency key');

    // On identity match, record is retired
    assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null, 'Record must be retired on success');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock must be released');
  } finally {
    apiClient.post = originalPost;
    NetworkConnectivity.resetForTesting();
    FinancialRecoveryStorage.resetForTesting();
    RecoveryCoordinator.resetForTesting();
  }
});

test('Resilience 8: Duplicate online events fire at most ONE recovery retry (Single-Flight)', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  RecoveryCoordinator.resetForTesting();
  const mockStore = new MockSecureStore();

  const originalKey = 'idem-single-flight-888';
  const pendingRecord = {
    schemaVersion: 1,
    operationId: 'op-single-flight-8',
    type: 'EXCHANGE',
    idempotencyKey: originalKey,
    payload: { quoteId: 'quote-sf-8' },
    dispatchedAt: Date.now() - 60000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingRecord));
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  let httpCalls = 0;
  let resolvePost;
  const postPromise = new Promise((resolve) => {
    resolvePost = resolve;
  });

  const originalPost = apiClient.post;
  apiClient.post = async () => {
    httpCalls++;
    await postPromise;
    return {
      data: {
        success: true,
        quoteId: 'quote-sf-8'
      }
    };
  };

  try {
    // Fire 3 online events in rapid succession while the first request is pending
    const p1 = RecoveryCoordinator.notifyOnline();
    const p2 = RecoveryCoordinator.notifyOnline();
    const p3 = RecoveryCoordinator.notifyOnline();

    // Release HTTP dispatch
    resolvePost();
    await Promise.all([p1, p2, p3]);

    assert.equal(httpCalls, 1, 'Duplicate online events must result in exactly 1 HTTP retry');
  } finally {
    apiClient.post = originalPost;
    NetworkConnectivity.resetForTesting();
    FinancialRecoveryStorage.resetForTesting();
    RecoveryCoordinator.resetForTesting();
  }
});

test('Resilience 9: Foreground + Online Race triggers at most one recovery attempt', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  RecoveryCoordinator.resetForTesting();
  const mockStore = new MockSecureStore();

  const pendingRecord = {
    schemaVersion: 1,
    operationId: 'op-race-9',
    type: 'EXCHANGE',
    idempotencyKey: 'idem-race-999',
    payload: { quoteId: 'quote-race-9' },
    dispatchedAt: Date.now() - 60000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingRecord));
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  let httpCalls = 0;
  let resolvePost;
  const postPromise = new Promise((resolve) => {
    resolvePost = resolve;
  });

  const originalPost = apiClient.post;
  apiClient.post = async () => {
    httpCalls++;
    await postPromise;
    return {
      data: {
        success: true,
        quoteId: 'quote-race-9'
      }
    };
  };

  try {
    // Concurrent race: foreground + online fired simultaneously
    const pForeground = RecoveryCoordinator.notifyForeground();
    const pOnline = RecoveryCoordinator.notifyOnline();

    resolvePost();
    await Promise.all([pForeground, pOnline]);

    assert.equal(httpCalls, 1, 'Foreground + Online race must dispatch at most ONE HTTP request');
  } finally {
    apiClient.post = originalPost;
    NetworkConnectivity.resetForTesting();
    FinancialRecoveryStorage.resetForTesting();
    RecoveryCoordinator.resetForTesting();
  }
});

test('Resilience 10: Request cancellation after dispatch retains recovery record (Unknown Outcome)', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const originalPost = apiClient.post;
  const cancelKey = 'idem-cancel-test-10';

  apiClient.post = async () => {
    const cancelErr = new Error('Request canceled by user or AbortController');
    cancelErr.name = 'CanceledError';
    cancelErr.isAxiosError = true;
    throw cancelErr;
  };

  try {
    const { mutation } = extractHook(useExecuteExchangeMutation);
    await assert.rejects(
      async () => {
        await mutation.mutateAsync({
          dto: { quoteId: 'quote-cancel-test' },
          idempotencyKey: cancelKey
        });
      }
    );

    // Cancellation AFTER dispatch must retain record!
    const raw = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
    assert.ok(raw, 'Cancellation after dispatch must preserve recovery record');
    const parsed = JSON.parse(raw);
    assert.equal(parsed.idempotencyKey, cancelKey);
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Resilience 11: New key prohibition - recovery retry strictly reuses persisted key across all operation types', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  RecoveryCoordinator.resetForTesting();
  const mockStore = new MockSecureStore();

  const operations = [
    {
      type: 'TRANSFER',
      key: 'orig-transfer-key-11',
      payload: { beneficiaryId: 'ben-11', currency: 'USD', amountCents: '100' },
      pin: '5555',
      expectedUrl: '/api/transfers',
      mockResponse: { data: { success: true, transfer: { id: 'tx-11', amountCents: '100', currency: 'USD', beneficiaryId: 'ben-11' } } }
    },
    {
      type: 'DEPOSIT',
      key: 'orig-deposit-key-11',
      payload: { currency: 'EUR', amountCents: '200' },
      expectedUrl: '/api/wallet/deposit',
      mockResponse: { data: { success: true, depositId: 'dep-11' } }
    },
    {
      type: 'EXCHANGE',
      key: 'orig-exchange-key-11',
      payload: { quoteId: 'quote-11' },
      expectedUrl: '/api/exchange',
      mockResponse: { data: { success: true, quoteId: 'quote-11' } }
    }
  ];

  for (const op of operations) {
    mockStore.clear();
    FinancialRecoveryStorage.resetForTesting();
    RecoveryCoordinator.resetForTesting();

    const pendingRecord = {
      schemaVersion: 1,
      operationId: `op-key-test-${op.type}`,
      type: op.type,
      idempotencyKey: op.key,
      payload: op.payload,
      dispatchedAt: Date.now() - 10000
    };
    await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingRecord));
    FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
    await FinancialRecoveryStorage.initializeOnAppStartup();

    let dispatchedKey = '';
    const originalPost = apiClient.post;
    apiClient.post = async (url, data, config) => {
      dispatchedKey = config?.headers?.['Idempotency-Key'];
      return op.mockResponse;
    };

    try {
      await RecoveryCoordinator.triggerRecovery('KEY_CHECK', op.pin);
      assert.equal(dispatchedKey, op.key, `Operation ${op.type} MUST reuse the exact original idempotency key on recovery retry`);
    } finally {
      apiClient.post = originalPost;
    }
  }

  FinancialRecoveryStorage.resetForTesting();
  RecoveryCoordinator.resetForTesting();
});

test('Resilience 12: Existing Phase 1 and normal online transactions continue executing without regression', async () => {
  FinancialRecoveryStorage.resetForTesting();
  NetworkConnectivity.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  assert.equal(NetworkConnectivity.isOnline(), true, 'Default state must be online');
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Clean state must be unlocked');

  const originalPost = apiClient.post;
  apiClient.post = async (url) => {
    return {
      data: {
        success: true,
        transfer: {
          id: 'tx-clean-reg-12',
          transfer_id: 'tx-clean-reg-12',
          amountCents: '999',
          amount_cents: 999,
          currency: 'USD',
          sourceCurrency: 'USD',
          beneficiaryId: 'ben-clean-12'
        }
      }
    };
  };

  try {
    const { mutation } = extractHook(useExecuteTransferMutation);
    const result = await mutation.mutateAsync({
      dto: { beneficiaryId: 'ben-clean-12', currency: 'USD', amountCents: '999', pin: '1234' },
      idempotencyKey: 'clean-online-key-12'
    });

    assert.equal(result.transfer.id, 'tx-clean-reg-12');
    assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null, 'Record cleanly retired');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock unlocked');
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});
