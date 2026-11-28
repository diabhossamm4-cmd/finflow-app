import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useExecuteTransferMutation } from '../src/hooks/use-transfers.ts';
import { useDepositMutation } from '../src/hooks/use-wallet.ts';
import { useExecuteExchangeMutation } from '../src/hooks/use-exchange.ts';
import { TransferApi } from '../src/services/api/transfer.api.ts';
import { WalletApi } from '../src/services/api/wallet.api.ts';
import { ExchangeApi } from '../src/services/api/exchange.api.ts';
import {
  FinancialRecoveryStorage,
  FINFLOW_RECOVERY_KEY
} from '../src/services/storage/financial-recovery-storage.ts';
import { apiClient } from '../src/services/api/client.ts';
import { FinancialLockError } from '../src/utils/financial-errors.ts';

class MockSecureStore {
  constructor() {
    this.storage = new Map();
    this.failSetItem = false;
    this.failGetItem = false;
    this.setItemLog = [];
  }

  async getItemAsync(key) {
    if (this.failGetItem) {
      throw new Error('Keystore read failure simulated');
    }
    return this.storage.get(key) || null;
  }

  async setItemAsync(key, value) {
    if (this.failSetItem) {
      throw new Error('Keystore write failure simulated');
    }
    this.setItemLog.push({ key, value, timestamp: Date.now() });
    this.storage.set(key, value);
  }

  async deleteItemAsync(key) {
    this.storage.delete(key);
  }

  clear() {
    this.storage.clear();
    this.failSetItem = false;
    this.failGetItem = false;
    this.setItemLog = [];
  }
}

function extractHook(hookFn) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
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

test('Production Hook Integration 1: useExecuteTransferMutation executes through guarded pipeline with pre-dispatch persistence', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const callOrder = [];
  const originalPost = apiClient.post;

  const mockTransferResponse = {
    data: {
      success: true,
      transfer: {
        id: 'tx-guard-999',
        transfer_id: 'tx-guard-999',
        amountCents: '15000',
        amount_cents: 15000,
        currency: 'USD',
        sourceCurrency: 'USD',
        beneficiaryId: 'ben-verified-1'
      }
    }
  };

  mockStore.setItemAsync = async (key, val) => {
    callOrder.push({ type: 'SECURESTORE_WRITE', key, val });
    mockStore.storage.set(key, val);
  };

  apiClient.post = async (url, data, config) => {
    callOrder.push({ type: 'HTTP_POST', url, data, config });
    return mockTransferResponse;
  };

  try {
    const { mutation } = extractHook(useExecuteTransferMutation);
    const testIdempotencyKey = 'idem-transfer-hook-test-1';

    const result = await mutation.mutateAsync({
      dto: {
        beneficiaryId: 'ben-verified-1',
        currency: 'USD',
        amountCents: '15000',
        pin: '4321',
        reference: 'Production hook test'
      },
      idempotencyKey: testIdempotencyKey
    });

    // 1. Verify Call Order: SecureStore MUST be written BEFORE HTTP POST
    assert.equal(callOrder.length, 2, 'Must have exactly 1 persistence write and 1 HTTP dispatch');
    assert.equal(callOrder[0].type, 'SECURESTORE_WRITE', 'Step 1 must be SecureStore persistence');
    assert.equal(callOrder[1].type, 'HTTP_POST', 'Step 2 must be HTTP network dispatch');

    // 2. Verify SecureStore Record Contents
    const writtenRecord = JSON.parse(callOrder[0].val);
    assert.equal(writtenRecord.type, 'TRANSFER');
    assert.equal(writtenRecord.idempotencyKey, testIdempotencyKey);
    assert.equal(writtenRecord.payload.beneficiaryId, 'ben-verified-1');
    assert.equal(writtenRecord.payload.amountCents, '15000');
    assert.equal(writtenRecord.payload.currency, 'USD');

    // 3. CRITICAL INVARIANT: PIN is NEVER persisted to SecureStore!
    assert.equal(writtenRecord.payload.pin, undefined, 'PIN must be sanitized and omitted from SecureStore payload');

    // 4. Verify HTTP Request Details
    assert.equal(callOrder[1].url, '/api/transfers');
    assert.equal(callOrder[1].config.headers['Idempotency-Key'], testIdempotencyKey);
    assert.equal(callOrder[1].data.pin, '4321', 'PIN must be passed in the HTTP body for authorization');

    // 5. Verify Retirement on Matching Identity
    assert.equal(result.transfer.id, 'tx-guard-999');
    assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null, 'Record must be retired from SecureStore');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock must be released');
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Production Hook Integration 2: useDepositMutation executes through guarded pipeline and retains record (Rule 5)', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const callOrder = [];
  const originalPost = apiClient.post;

  const mockDepositResponse = {
    data: {
      success: true,
      depositId: 'dep-guard-111',
      walletId: 'w-100',
      amountCents: '25000',
      currency: 'USD',
      status: 'COMPLETED'
    }
  };

  mockStore.setItemAsync = async (key, val) => {
    callOrder.push({ type: 'SECURESTORE_WRITE', key, val });
    mockStore.storage.set(key, val);
  };

  apiClient.post = async (url, data, config) => {
    callOrder.push({ type: 'HTTP_POST', url, data, config });
    return mockDepositResponse;
  };

  try {
    const { mutation } = extractHook(useDepositMutation);
    const testIdempotencyKey = 'idem-deposit-hook-test-2';

    const result = await mutation.mutateAsync({
      dto: {
        currency: 'USD',
        amountCents: '25000'
      },
      idempotencyKey: testIdempotencyKey
    });

    // 1. Verify Call Order: SecureStore written BEFORE HTTP POST
    assert.equal(callOrder.length, 2);
    assert.equal(callOrder[0].type, 'SECURESTORE_WRITE');
    assert.equal(callOrder[1].type, 'HTTP_POST');

    // 2. Verify SecureStore Record Contents
    const writtenRecord = JSON.parse(callOrder[0].val);
    assert.equal(writtenRecord.type, 'DEPOSIT');
    assert.equal(writtenRecord.idempotencyKey, testIdempotencyKey);
    assert.equal(writtenRecord.payload.currency, 'USD');
    assert.equal(writtenRecord.payload.amountCents, '25000');

    // 3. Verify HTTP Request Details
    assert.equal(callOrder[1].url, '/api/wallet/deposit');
    assert.equal(callOrder[1].config.headers['Idempotency-Key'], testIdempotencyKey);

    // 4. CRITICAL RULE 5: Deposit responses RETAIN the record and keep lock active!
    assert.ok(mockStore.storage.get(FINFLOW_RECOVERY_KEY), 'Deposit record MUST be retained in SecureStore');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Financial mutation lock MUST remain active');
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Production Hook Integration 3: useExecuteExchangeMutation executes through guarded pipeline and retires on quoteId match', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const callOrder = [];
  const originalPost = apiClient.post;

  const mockExchangeResponse = {
    data: {
      success: true,
      transactionId: 'fx-tx-777',
      quoteId: 'quote-verified-xyz',
      fromCurrency: 'USD',
      toCurrency: 'EUR',
      fromAmountCents: '10000',
      toAmountCents: '9200'
    }
  };

  mockStore.setItemAsync = async (key, val) => {
    callOrder.push({ type: 'SECURESTORE_WRITE', key, val });
    mockStore.storage.set(key, val);
  };

  apiClient.post = async (url, data, config) => {
    callOrder.push({ type: 'HTTP_POST', url, data, config });
    return mockExchangeResponse;
  };

  try {
    const { mutation } = extractHook(useExecuteExchangeMutation);
    const testIdempotencyKey = 'idem-exchange-hook-test-3';

    const result = await mutation.mutateAsync({
      dto: { quoteId: 'quote-verified-xyz' },
      idempotencyKey: testIdempotencyKey
    });

    // 1. Verify Call Order: SecureStore written BEFORE HTTP POST
    assert.equal(callOrder.length, 2);
    assert.equal(callOrder[0].type, 'SECURESTORE_WRITE');
    assert.equal(callOrder[1].type, 'HTTP_POST');

    // 2. Verify SecureStore Record Contents
    const writtenRecord = JSON.parse(callOrder[0].val);
    assert.equal(writtenRecord.type, 'EXCHANGE');
    assert.equal(writtenRecord.idempotencyKey, testIdempotencyKey);
    assert.equal(writtenRecord.payload.quoteId, 'quote-verified-xyz');

    // 3. Verify HTTP Request Details
    assert.equal(callOrder[1].url, '/api/exchange');
    assert.equal(callOrder[1].config.headers['Idempotency-Key'], testIdempotencyKey);

    // 4. Verify Retirement on Matching quoteId
    assert.equal(result.quoteId, 'quote-verified-xyz');
    assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null, 'Record must be retired from SecureStore');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock must be released');
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Production Hook Integration 4: SecureStore persistence failure halts execution before HTTP dispatch across all operations', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  // Simulate hardware failure on write
  mockStore.failSetItem = true;
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const originalPost = apiClient.post;
  let httpCalls = 0;
  apiClient.post = async () => {
    httpCalls++;
    assert.fail('HTTP dispatch must NEVER be reached when SecureStore persistence fails');
  };

  try {
    // 1. Transfer Hook
    const { mutation: transferMut } = extractHook(useExecuteTransferMutation);
    await assert.rejects(
      async () => {
        await transferMut.mutateAsync({
          dto: {
            beneficiaryId: 'ben-fail-1',
            currency: 'USD',
            amountCents: '5000',
            pin: '1234'
          },
          idempotencyKey: 'fail-persist-key-1'
        });
      },
      (err) => err instanceof FinancialLockError || String(err).includes('PERSISTENCE_FAILURE')
    );
    assert.equal(httpCalls, 0, 'Transfer HTTP request must NOT be dispatched');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Must fail closed with lock active');

    // Reset lock for deposit test
    FinancialRecoveryStorage.resetForTesting();
    FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

    // 2. Deposit Hook
    const { mutation: depositMut } = extractHook(useDepositMutation);
    await assert.rejects(
      async () => {
        await depositMut.mutateAsync({
          dto: { currency: 'EUR', amountCents: '3000' },
          idempotencyKey: 'fail-persist-key-2'
        });
      },
      (err) => err instanceof FinancialLockError || String(err).includes('PERSISTENCE_FAILURE')
    );
    assert.equal(httpCalls, 0, 'Deposit HTTP request must NOT be dispatched');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Must fail closed with lock active');

    // Reset lock for exchange test
    FinancialRecoveryStorage.resetForTesting();
    FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

    // 3. Exchange Hook
    const { mutation: exchangeMut } = extractHook(useExecuteExchangeMutation);
    await assert.rejects(
      async () => {
        await exchangeMut.mutateAsync({
          dto: { quoteId: 'quote-fail-3' },
          idempotencyKey: 'fail-persist-key-3'
        });
      },
      (err) => err instanceof FinancialLockError || String(err).includes('PERSISTENCE_FAILURE')
    );
    assert.equal(httpCalls, 0, 'Exchange HTTP request must NOT be dispatched');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Must fail closed with lock active');
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Production Hook Integration 5: Active recovery lock blocks all new transactions at mutation boundary before HTTP', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();

  // Seed an unresolved pending recovery record
  const pendingRecord = {
    schemaVersion: 1,
    operationId: 'op-unresolved-123',
    type: 'TRANSFER',
    idempotencyKey: 'key-unresolved-123',
    payload: {
      beneficiaryId: 'ben-pending-99',
      currency: 'USD',
      amountCents: '1000'
    },
    dispatchedAt: Date.now() - 60000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingRecord));
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  // Initialize startup gate (loads record, sets isLocked = true)
  await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Initial state must be locked');

  const originalPost = apiClient.post;
  let httpCalls = 0;
  apiClient.post = async () => {
    httpCalls++;
    assert.fail('HTTP POST must NEVER be called while a recovery record is pending');
  };

  try {
    const { mutation: transferMut } = extractHook(useExecuteTransferMutation);
    const { mutation: depositMut } = extractHook(useDepositMutation);
    const { mutation: exchangeMut } = extractHook(useExecuteExchangeMutation);

    // 1. Attempt new Transfer
    await assert.rejects(
      async () => {
        await transferMut.mutateAsync({
          dto: {
            beneficiaryId: 'ben-new-1',
            currency: 'USD',
            amountCents: '2000',
            pin: '9999'
          },
          idempotencyKey: 'new-key-while-locked'
        });
      },
      (err) => err instanceof FinancialLockError && err.message.includes('FINANCIAL_MUTATION_LOCKED')
    );

    // 2. Attempt new Deposit
    await assert.rejects(
      async () => {
        await depositMut.mutateAsync({
          dto: { currency: 'USD', amountCents: '5000' },
          idempotencyKey: 'new-key-while-locked'
        });
      },
      (err) => err instanceof FinancialLockError && err.message.includes('FINANCIAL_MUTATION_LOCKED')
    );

    // 3. Attempt new Exchange
    await assert.rejects(
      async () => {
        await exchangeMut.mutateAsync({
          dto: { quoteId: 'quote-new-while-locked' },
          idempotencyKey: 'new-key-while-locked'
        });
      },
      (err) => err instanceof FinancialLockError && err.message.includes('FINANCIAL_MUTATION_LOCKED')
    );

    // Confirm zero HTTP calls occurred across all three hooks
    assert.equal(httpCalls, 0, 'All three financial mutation attempts must be rejected before HTTP dispatch');
  } finally {
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

test('Production Hook Integration 6: Anti-Regression Guard verifies hooks invoke guarded methods and not legacy raw methods', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  let guardedTransferCalls = 0;
  let guardedDepositCalls = 0;
  let guardedExchangeCalls = 0;

  const originalGuardedTransfer = TransferApi.executeGuardedTransfer;
  const originalGuardedDeposit = WalletApi.executeGuardedDeposit;
  const originalGuardedExchange = ExchangeApi.executeGuardedExchange;

  TransferApi.executeGuardedTransfer = async (dto, key) => {
    guardedTransferCalls++;
    return originalGuardedTransfer.call(TransferApi, dto, key);
  };

  WalletApi.executeGuardedDeposit = async (dto, key) => {
    guardedDepositCalls++;
    return originalGuardedDeposit.call(WalletApi, dto, key);
  };

  ExchangeApi.executeGuardedExchange = async (dto, key) => {
    guardedExchangeCalls++;
    return originalGuardedExchange.call(ExchangeApi, dto, key);
  };

  const originalPost = apiClient.post;
  apiClient.post = async (url) => {
    if (url === '/api/transfers') {
      return {
        data: {
          success: true,
          transfer: {
            id: 'tx-anti-reg-1',
            transfer_id: 'tx-anti-reg-1',
            amountCents: '100',
            amount_cents: 100,
            currency: 'USD',
            sourceCurrency: 'USD',
            beneficiaryId: 'ben-anti-1'
          }
        }
      };
    }
    if (url === '/api/wallet/deposit') {
      return { data: { success: true, depositId: 'dep-anti-1' } };
    }
    if (url === '/api/exchange') {
      return { data: { success: true, quoteId: 'quote-anti-1' } };
    }
    return { data: { success: true } };
  };

  try {
    const { mutation: transferMut } = extractHook(useExecuteTransferMutation);
    await transferMut.mutateAsync({
      dto: { beneficiaryId: 'ben-anti-1', currency: 'USD', amountCents: '100', pin: '1111' },
      idempotencyKey: 'anti-key-1'
    });
    assert.equal(guardedTransferCalls, 1, 'useExecuteTransferMutation MUST invoke TransferApi.executeGuardedTransfer');

    // Reset lock for deposit
    FinancialRecoveryStorage.resetForTesting();
    mockStore.clear();
    FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
    await FinancialRecoveryStorage.initializeOnAppStartup();

    const { mutation: depositMut } = extractHook(useDepositMutation);
    await depositMut.mutateAsync({
      dto: { currency: 'USD', amountCents: '100' },
      idempotencyKey: 'anti-key-2'
    });
    assert.equal(guardedDepositCalls, 1, 'useDepositMutation MUST invoke WalletApi.executeGuardedDeposit');

    // Reset lock for exchange
    FinancialRecoveryStorage.resetForTesting();
    mockStore.clear();
    FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
    await FinancialRecoveryStorage.initializeOnAppStartup();

    const { mutation: exchangeMut } = extractHook(useExecuteExchangeMutation);
    await exchangeMut.mutateAsync({
      dto: { quoteId: 'quote-anti-1' },
      idempotencyKey: 'anti-key-3'
    });
    assert.equal(guardedExchangeCalls, 1, 'useExecuteExchangeMutation MUST invoke ExchangeApi.executeGuardedExchange');
  } finally {
    TransferApi.executeGuardedTransfer = originalGuardedTransfer;
    WalletApi.executeGuardedDeposit = originalGuardedDeposit;
    ExchangeApi.executeGuardedExchange = originalGuardedExchange;
    apiClient.post = originalPost;
    FinancialRecoveryStorage.resetForTesting();
  }
});

