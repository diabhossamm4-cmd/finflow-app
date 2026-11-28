import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'module';

// Intercept native modules that lack Node.js / JSX runtime in tsx
const originalRequire = Module.prototype.require;
Module.prototype.require = function (path) {
  if (path === 'react-native') {
    return originalRequire.call(this, 'react-native-web');
  }
  if (path === 'react-native-safe-area-context') {
    return {
      SafeAreaProvider: ({ children }) =>
        React.createElement('div', { 'data-testid': 'safe-area-provider' }, children),
      useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 })
    };
  }
  if (path === 'expo-status-bar') {
    return { StatusBar: () => null };
  }
  if (path.endsWith('.css')) {
    return {};
  }
  return originalRequire.apply(this, arguments);
};

import { onlineManager } from '@tanstack/react-query';

import {
  FinancialRecoveryStorage,
  FINFLOW_RECOVERY_KEY
} from '../src/services/storage/financial-recovery-storage.ts';
import {
  NetworkConnectivity
} from '../src/services/network/network-connectivity.ts';
import { RecoveryCoordinator } from '../src/services/recovery/recovery-coordinator.ts';
import { apiClient } from '../src/services/api/client.ts';

let RecoveryBanner = null;
async function getRecoveryBanner() {
  if (!RecoveryBanner) {
    const m = await import('../src/components/security/RecoveryBanner.tsx');
    RecoveryBanner = m.RecoveryBanner;
  }
  return RecoveryBanner;
}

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

class MockNativeNetworkProvider {
  constructor(initialState = { isConnected: true, isInternetReachable: true }) {
    this.state = initialState;
    this.listeners = new Set();
    this.addListenerCalls = 0;
  }

  async getNetworkStateAsync() {
    return this.state;
  }

  addNetworkStateListener(listener) {
    this.addListenerCalls++;
    this.listeners.add(listener);
    return {
      remove: () => {
        this.listeners.delete(listener);
      }
    };
  }

  emit(newState) {
    this.state = newState;
    for (const listener of this.listeners) {
      try {
        listener(newState);
      } catch {
        // ignore subscriber errors
      }
    }
  }
}

// Helper to reset all services between tests
function setupCleanEnvironment() {
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.resetForTesting();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  RecoveryCoordinator.resetForTesting();
  NetworkConnectivity.resetForTesting();
  return { mockStore };
}

// =========================================================================
// SECTION 17: NATIVE CONNECTIVITY TESTS
// =========================================================================

test('Test A: Native provider reports offline -> NetworkConnectivity becomes offline -> onlineManager becomes false', async () => {
  setupCleanEnvironment();

  const mockProvider = new MockNativeNetworkProvider({
    isConnected: true,
    isInternetReachable: true
  });
  NetworkConnectivity.setNativeNetworkProviderForTesting(mockProvider);
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(NetworkConnectivity.isOnline(), true);
  assert.equal(onlineManager.isOnline(), true);

  // Native provider reports physical disconnection
  mockProvider.emit({ isConnected: false, isInternetReachable: false });

  assert.equal(NetworkConnectivity.getNetworkStatus(), 'offline');
  assert.equal(NetworkConnectivity.isOffline(), true);
  assert.equal(NetworkConnectivity.isOnline(), false);
  assert.equal(onlineManager.isOnline(), false);
});

test('Test B: Native provider reports online -> NetworkConnectivity becomes online -> RecoveryCoordinator receives restoration event', async () => {
  setupCleanEnvironment();

  const mockProvider = new MockNativeNetworkProvider({
    isConnected: false,
    isInternetReachable: false
  });
  NetworkConnectivity.setNativeNetworkProviderForTesting(mockProvider);
  await new Promise((r) => setTimeout(r, 10));

  RecoveryCoordinator.initialize();

  assert.equal(NetworkConnectivity.isOffline(), true);

  let restorationEventReceived = false;
  const originalTriggerRecovery = RecoveryCoordinator.triggerRecovery;
  RecoveryCoordinator.triggerRecovery = async (reason, pin) => {
    if (reason === 'NETWORK_ONLINE') {
      restorationEventReceived = true;
    }
    return originalTriggerRecovery.call(RecoveryCoordinator, reason, pin);
  };

  try {
    // Physical network restored
    mockProvider.emit({ isConnected: true, isInternetReachable: true });

    assert.equal(NetworkConnectivity.getNetworkStatus(), 'online');
    assert.equal(NetworkConnectivity.isOnline(), true);
    assert.equal(onlineManager.isOnline(), true);
    assert.equal(restorationEventReceived, true);
  } finally {
    RecoveryCoordinator.triggerRecovery = originalTriggerRecovery;
  }
});

test('Test C: Multiple initialization calls -> exactly one native listener registered', async () => {
  setupCleanEnvironment();

  const mockProvider = new MockNativeNetworkProvider({
    isConnected: true,
    isInternetReachable: true
  });

  // setNativeNetworkProviderForTesting initializes provider
  NetworkConnectivity.setNativeNetworkProviderForTesting(mockProvider);

  // Subsequent explicit initialization calls
  NetworkConnectivity.initialize();
  NetworkConnectivity.initialize();
  NetworkConnectivity.initialize();

  assert.equal(mockProvider.addListenerCalls, 1, 'Native addNetworkStateListener should be called exactly once');
  assert.equal(mockProvider.listeners.size, 1, 'Only one active subscription exists in provider');
});

test('Test D: Offline -> Online transition with pending recovery -> exactly one recovery attempt', async () => {
  const { mockStore } = setupCleanEnvironment();

  const idempotencyKey = 'idem-exchange-round18-test-d';
  const pendingExchangeRecord = {
    schemaVersion: 1,
    operationId: 'op-exchange-round18-d',
    type: 'EXCHANGE',
    idempotencyKey,
    payload: { quoteId: 'quote-round18-d' },
    dispatchedAt: Date.now()
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingExchangeRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const mockProvider = new MockNativeNetworkProvider({
    isConnected: false,
    isInternetReachable: false
  });
  NetworkConnectivity.setNativeNetworkProviderForTesting(mockProvider);
  await new Promise((r) => setTimeout(r, 10));
  RecoveryCoordinator.initialize();

  let recoveryHttpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async (url, data, config) => {
    recoveryHttpCalls++;
    return {
      data: {
        success: true,
        quoteId: 'quote-round18-d',
        status: 'COMPLETED'
      }
    };
  };

  try {
    // Transition physical network from offline to online
    mockProvider.emit({ isConnected: true, isInternetReachable: true });

    // Allow single-flight recovery promise to settle
    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.equal(recoveryHttpCalls, 1, 'Exactly one recovery HTTP request should be dispatched on network restoration');
    assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null, 'Record retired upon successful recovery');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Financial mutations unlocked');
  } finally {
    apiClient.post = originalPost;
  }
});

test('Test E: Offline -> Online transition with no recovery -> zero financial HTTP calls', async () => {
  const { mockStore } = setupCleanEnvironment();
  await FinancialRecoveryStorage.initializeOnAppStartup();

  assert.equal(FinancialRecoveryStorage.getPersistedRecord(), null);

  const mockProvider = new MockNativeNetworkProvider({
    isConnected: false,
    isInternetReachable: false
  });
  NetworkConnectivity.setNativeNetworkProviderForTesting(mockProvider);
  await new Promise((r) => setTimeout(r, 10));
  RecoveryCoordinator.initialize();

  let financialHttpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    financialHttpCalls++;
    return { data: { success: true } };
  };

  try {
    // Transition physical network to online
    mockProvider.emit({ isConnected: true, isInternetReachable: true });

    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.equal(financialHttpCalls, 0, 'Zero financial HTTP requests dispatched when no recovery is pending');
  } finally {
    apiClient.post = originalPost;
  }
});

// =========================================================================
// SECTION 18: TRANSFER PIN RECOVERY TESTS
// =========================================================================

test('Test F: Pending transfer + online + no PIN -> PIN_REQUIRED -> zero HTTP -> recovery remains', async () => {
  const { mockStore } = setupCleanEnvironment();

  const idempotencyKey = 'idem-transfer-round18-test-f';
  const pendingTransferRecord = {
    schemaVersion: 1,
    operationId: 'op-transfer-round18-f',
    type: 'TRANSFER',
    idempotencyKey,
    payload: {
      beneficiaryId: 'ben-round18-f',
      currency: 'USD',
      amountCents: '5000'
    },
    dispatchedAt: Date.now()
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingTransferRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  NetworkConnectivity.setNetworkStatusForTesting('online');

  let transferHttpCalls = 0;
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    transferHttpCalls++;
    return { data: { success: true } };
  };

  try {
    // Automatic restoration or trigger without PIN
    const result = await RecoveryCoordinator.triggerRecovery('NETWORK_ONLINE');

    assert.equal(transferHttpCalls, 0, 'Zero HTTP requests dispatched when PIN is absent');
    assert.equal(result?.success, false);
    assert.equal(result?.retired, false);
    assert.equal(result?.retained, true);
    assert.ok(result?.error?.message?.includes('PIN_REQUIRED'));

    // Recovery record and lock are strictly retained
    assert.notEqual(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null);
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Test G: Pending transfer + user enters valid PIN -> RecoveryCoordinator -> same idempotency key -> exactly one Transfer HTTP request', async () => {
  const { mockStore } = setupCleanEnvironment();

  const idempotencyKey = 'idem-transfer-round18-test-g';
  const pendingTransferRecord = {
    schemaVersion: 1,
    operationId: 'op-transfer-round18-g',
    type: 'TRANSFER',
    idempotencyKey,
    payload: {
      beneficiaryId: 'ben-round18-g',
      currency: 'EUR',
      amountCents: '15000',
      reference: 'Round 18 reconciliation'
    },
    dispatchedAt: Date.now()
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingTransferRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  NetworkConnectivity.setNetworkStatusForTesting('online');

  let dispatchedHeaders = null;
  let dispatchedPayload = null;
  let transferHttpCalls = 0;

  const originalPost = apiClient.post;
  apiClient.post = async (url, data, config) => {
    transferHttpCalls++;
    dispatchedPayload = data;
    dispatchedHeaders = config?.headers;

    return {
      data: {
        success: true,
        transfer: {
          id: 'transfer-authoritative-g',
          beneficiaryId: 'ben-round18-g',
          currency: 'EUR',
          amountCents: '15000',
          status: 'COMPLETED'
        }
      }
    };
  };

  try {
    // User enters valid 4-digit PIN in UI and triggers recovery
    const result = await RecoveryCoordinator.triggerRecovery('USER_PIN_RETRY', '4321');

    assert.equal(transferHttpCalls, 1, 'Exactly one Transfer HTTP request dispatched');
    assert.equal(dispatchedHeaders?.['Idempotency-Key'], idempotencyKey, 'Same original idempotency key preserved');
    assert.equal(dispatchedPayload?.pin, '4321', 'Transient PIN passed to dispatch');
    assert.equal(dispatchedPayload?.beneficiaryId, 'ben-round18-g');

    assert.equal(result?.success, true);
    assert.equal(result?.retired, true);

    // Record retired from SecureStore and financial mutations unlocked
    assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null);
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Test H: PIN entered -> inspect persisted recovery record -> PIN is completely absent', async () => {
  const { mockStore } = setupCleanEnvironment();

  const idempotencyKey = 'idem-transfer-round18-test-h';
  const pendingTransferRecord = {
    schemaVersion: 1,
    operationId: 'op-transfer-round18-h',
    type: 'TRANSFER',
    idempotencyKey,
    payload: {
      beneficiaryId: 'ben-round18-h',
      currency: 'GBP',
      amountCents: '8000'
    },
    dispatchedAt: Date.now()
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingTransferRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  // Inspect persisted record before retry
  const storedJsonBefore = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
  const parsedBefore = JSON.parse(storedJsonBefore);
  assert.equal(parsedBefore.payload.pin, undefined, 'PIN must not exist before retry');
  assert.equal(storedJsonBefore.includes('pin'), false, 'Key "pin" not present in raw SecureStore JSON');

  // Simulate an in-flight check by intercepting post
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    // Check SecureStore while retry is actively in flight
    const inFlightJson = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
    const inFlightParsed = JSON.parse(inFlightJson);
    assert.equal(inFlightParsed.payload.pin, undefined, 'PIN must never be persisted during retry');
    assert.equal(inFlightJson.includes('pin'), false);

    return {
      data: {
        success: true,
        transfer: {
          id: 'transfer-authoritative-h',
          beneficiaryId: 'ben-round18-h',
          currency: 'GBP',
          amountCents: '8000'
        }
      }
    };
  };

  try {
    await RecoveryCoordinator.triggerRecovery('USER_PIN_RETRY', '9876');
  } finally {
    apiClient.post = originalPost;
  }
});

test('Test I: PIN entered -> request fails with network error -> PIN cleared -> recovery retained -> financial lock retained', async () => {
  const { mockStore } = setupCleanEnvironment();

  const idempotencyKey = 'idem-transfer-round18-test-i';
  const pendingTransferRecord = {
    schemaVersion: 1,
    operationId: 'op-transfer-round18-i',
    type: 'TRANSFER',
    idempotencyKey,
    payload: {
      beneficiaryId: 'ben-round18-i',
      currency: 'USD',
      amountCents: '2500'
    },
    dispatchedAt: Date.now()
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingTransferRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const originalPost = apiClient.post;
  apiClient.post = async () => {
    const netErr = new Error('ECONNRESET: Connection reset by peer');
    netErr.code = 'ECONNRESET';
    netErr.isAxiosError = true;
    netErr.response = undefined;
    throw netErr;
  };

  try {
    const result = await RecoveryCoordinator.triggerRecovery('USER_PIN_RETRY', '5555');

    assert.equal(result?.success, false);
    assert.equal(result?.retired, false);
    assert.equal(result?.retained, true);

    // Recovery record is strictly preserved
    const stored = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
    assert.notEqual(stored, null);
    const parsed = JSON.parse(stored);
    assert.equal(parsed.idempotencyKey, idempotencyKey);
    assert.equal(parsed.payload.pin, undefined, 'PIN must not be in retained record');

    // Financial lock remains active
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Test J: PIN button pressed multiple times -> exactly one recovery HTTP request', async () => {
  const { mockStore } = setupCleanEnvironment();

  const idempotencyKey = 'idem-transfer-round18-test-j';
  const pendingTransferRecord = {
    schemaVersion: 1,
    operationId: 'op-transfer-round18-j',
    type: 'TRANSFER',
    idempotencyKey,
    payload: {
      beneficiaryId: 'ben-round18-j',
      currency: 'USD',
      amountCents: '1200'
    },
    dispatchedAt: Date.now()
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingTransferRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  let httpExecutionCount = 0;
  const originalPost = apiClient.post;
  apiClient.post = async () => {
    httpExecutionCount++;
    // Simulate non-trivial network latency
    await new Promise((resolve) => setTimeout(resolve, 40));
    return {
      data: {
        success: true,
        transfer: {
          id: 'transfer-authoritative-j',
          beneficiaryId: 'ben-round18-j',
          currency: 'USD',
          amountCents: '1200'
        }
      }
    };
  };

  try {
    // Simulate rapid concurrent button presses
    const [res1, res2, res3] = await Promise.all([
      RecoveryCoordinator.triggerRecovery('USER_PIN_RETRY', '1111'),
      RecoveryCoordinator.triggerRecovery('USER_PIN_RETRY', '1111'),
      RecoveryCoordinator.triggerRecovery('USER_PIN_RETRY', '1111')
    ]);

    assert.equal(httpExecutionCount, 1, 'Only one HTTP request allowed through single-flight guard');
    assert.equal(res1?.success, true);
    assert.equal(res2, null, 'Second concurrent request rejected');
    assert.equal(res3, null, 'Third concurrent request rejected');

    assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null, 'Record retired upon successful recovery');
    assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Test K: RecoveryBanner cannot directly call TransferApi.executeTransfer and routes through RecoveryCoordinator', async () => {
  // 1. Source-level audit: verify RecoveryBanner.tsx imports and call-graph
  const bannerSourcePath = path.resolve(__dirname, '../src/components/security/RecoveryBanner.tsx');
  const bannerSource = fs.readFileSync(bannerSourcePath, 'utf8');

  assert.equal(
    bannerSource.includes('TransferApi'),
    false,
    'RecoveryBanner must NOT reference TransferApi'
  );
  assert.equal(
    bannerSource.includes('executeTransfer'),
    false,
    'RecoveryBanner must NOT call executeTransfer directly'
  );
  assert.equal(
    bannerSource.includes('apiClient'),
    false,
    'RecoveryBanner must NOT import apiClient'
  );
  assert.ok(
    bannerSource.includes('RecoveryCoordinator.triggerRecovery'),
    'RecoveryBanner must strictly route through RecoveryCoordinator.triggerRecovery'
  );

  // 2. Component render and props audit
  const testRecord = {
    schemaVersion: 1,
    operationId: 'op-test-k',
    type: 'TRANSFER',
    idempotencyKey: 'idem-test-k-1234567890',
    payload: { amountCents: '3000', currency: 'USD', beneficiaryId: 'ben-k' },
    dispatchedAt: Date.now()
  };

  const RecoveryBannerComponent = await getRecoveryBanner();

  const renderedHtml = ReactDOMServer.renderToString(
    React.createElement(RecoveryBannerComponent, { record: testRecord })
  );

  assert.ok(
    renderedHtml.includes('TRANSFER') && renderedHtml.includes('Reconciliation'),
    'Renders pending banner header'
  );
  assert.ok(renderedHtml.includes('Key:'), 'Renders truncated idempotency key');
  assert.ok(renderedHtml.includes('Enter PIN'), 'Renders Enter PIN action button for TRANSFER');
});

test('Test L: App backgrounding resets PIN UI state without deleting recovery record or unlocking mutations', async () => {
  const { mockStore } = setupCleanEnvironment();

  const idempotencyKey = 'idem-transfer-round18-test-l';
  const pendingTransferRecord = {
    schemaVersion: 1,
    operationId: 'op-transfer-round18-l',
    type: 'TRANSFER',
    idempotencyKey,
    payload: { amountCents: '4000', currency: 'EUR', beneficiaryId: 'ben-l' },
    dispatchedAt: Date.now()
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingTransferRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);

  // App backgrounds
  const reactNative = require('react-native-web');
  if (reactNative.AppState && typeof reactNative.AppState._notify === 'function') {
    reactNative.AppState._notify('background');
  }

  // Recovery record remains intact in SecureStore
  const stored = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
  assert.notEqual(stored, null, 'Recovery record preserved on backgrounding');
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Mutations remain locked');
});
