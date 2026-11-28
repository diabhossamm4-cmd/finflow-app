import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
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
  if (path === 'expo-router') {
    return {
      Slot: () =>
        React.createElement(
          'div',
          { 'data-testid': 'actionable-slot' },
          'ACTIONABLE_FINANCIAL_ROUTE'
        )
    };
  }
  if (path.endsWith('.css')) {
    return {};
  }
  return originalRequire.apply(this, arguments);
};

// Import storage & stores directly
import {
  FinancialRecoveryStorage,
  FINFLOW_RECOVERY_KEY
} from '../src/services/storage/financial-recovery-storage.js';
import { useAuthStore } from '../src/stores/auth-store.js';
import { usePreferencesStore } from '../src/stores/preferences-store.js';

let RootLayoutComponent = null;
async function getRootLayout() {
  if (!RootLayoutComponent) {
    const layoutModule = await import('../app/_layout.tsx');
    RootLayoutComponent =
      typeof layoutModule.default === 'function'
        ? layoutModule.default
        : layoutModule.default.default;
  }
  return RootLayoutComponent;
}

class MockSecureStore {
  constructor() {
    this.storage = new Map();
    this.getItemHandler = null;
  }

  async getItemAsync(key) {
    if (this.getItemHandler) {
      return this.getItemHandler(key);
    }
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
    this.getItemHandler = null;
  }
}

async function renderRoot() {
  const Component = await getRootLayout();
  return ReactDOMServer.renderToString(React.createElement(Component));
}

test('Root Layout Integration 1: Delayed initialization using controlled promise blocks <Slot />', async () => {
  FinancialRecoveryStorage.resetForTesting();
  useAuthStore.setState({ isLoading: true });
  const mockStore = new MockSecureStore();

  let resolveInit;
  const initPromise = new Promise((resolve) => {
    resolveInit = resolve;
  });

  // Hold getItemAsync pending using controlled promise
  mockStore.getItemHandler = async () => initPromise;
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  // Trigger startup initialization (in-flight)
  const initCall = FinancialRecoveryStorage.initializeOnAppStartup();

  // Render actual Root Layout while initialization is unresolved
  const html = await renderRoot();

  // Gating assertions:
  assert.ok(
    html.includes('security-gate-splash'),
    'Security gate splash must be rendered while initialization is pending'
  );
  assert.equal(
    html.includes('actionable-slot'),
    false,
    '<Slot /> must NOT be mounted while initialization is pending'
  );
  assert.equal(
    html.includes('ACTIONABLE_FINANCIAL_ROUTE'),
    false,
    'Actionable financial screens must NOT be in the render tree'
  );

  // Financial mutation lock must be active
  assert.equal(
    FinancialRecoveryStorage.isMutationLocked(),
    true,
    'Financial mutation lock must be active during startup initialization'
  );

  // Resolve controlled promise cleanly with null (clean store) and complete auth
  resolveInit(null);
  await initCall;
  useAuthStore.setState({ isLoading: false });
  usePreferencesStore.setState({ isHydrated: true });

  // After clean resolution, render again
  const cleanHtml = await renderRoot();
  assert.equal(
    cleanHtml.includes('security-gate-splash'),
    false,
    'Splash must be removed after clean initialization'
  );
  assert.ok(
    cleanHtml.includes('actionable-slot'),
    '<Slot /> must mount after clean initialization'
  );
  assert.ok(
    cleanHtml.includes('ACTIONABLE_FINANCIAL_ROUTE'),
    'Financial screens are safely active only after gate resolves'
  );
  assert.equal(
    FinancialRecoveryStorage.isMutationLocked(),
    false,
    'Mutations are unlocked after clean initialization'
  );
});

test('Root Layout Integration 2: Direct deep-link cold start is blocked while gate is pending', async () => {
  FinancialRecoveryStorage.resetForTesting();
  useAuthStore.setState({ isLoading: true });
  const mockStore = new MockSecureStore();

  let resolveDeepLink;
  const controlledPromise = new Promise((resolve) => {
    resolveDeepLink = resolve;
  });
  mockStore.getItemHandler = async () => controlledPromise;
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  // Deep-link simulation: OS invokes URL finflow://(tabs)/transfer on cold start
  FinancialRecoveryStorage.initializeOnAppStartup();

  const html = await renderRoot();
  // Deep-link target route cannot render because <Slot /> is not mounted!
  assert.equal(html.includes('ACTIONABLE_FINANCIAL_ROUTE'), false);
  assert.ok(html.includes('security-gate-splash'));

  // Clean up
  resolveDeepLink(null);
  useAuthStore.setState({ isLoading: false });
  usePreferencesStore.setState({ isHydrated: true });
});

test('Root Layout Integration 3: Clean startup initialization mounts <Slot /> and enables mutations', async () => {
  FinancialRecoveryStorage.resetForTesting();
  useAuthStore.setState({ isLoading: false });
  usePreferencesStore.setState({ isHydrated: true });
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  // Empty store
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const html = await renderRoot();
  assert.equal(html.includes('security-gate-splash'), false);
  assert.equal(html.includes('security-fatal-block'), false);
  assert.ok(html.includes('actionable-slot'));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
});

test('Root Layout Integration 4: Valid pending recovery record mounts <Slot /> with banner and keeps mutations locked', async () => {
  FinancialRecoveryStorage.resetForTesting();
  useAuthStore.setState({ isLoading: false });
  usePreferencesStore.setState({ isHydrated: true });
  const mockStore = new MockSecureStore();

  const pendingRecord = {
    schemaVersion: 1,
    operationId: 'op-pending-123',
    type: 'TRANSFER',
    idempotencyKey: 'key-pending-123',
    payload: {
      beneficiaryId: 'ben-123',
      currency: 'USD',
      amountCents: '1000'
    },
    dispatchedAt: 1700000000000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(pendingRecord));
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await FinancialRecoveryStorage.initializeOnAppStartup();

  const html = await renderRoot();
  // Renders <Slot /> but WITH recovery banner
  assert.ok(html.includes('actionable-slot'));
  assert.ok(html.includes('recovery-banner'));
  assert.match(html, /Pending.*TRANSFER.*Reconciliation/);

  // CRITICAL: Financial mutations are STILL locked!
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Root Layout Integration 5: Corrupt / quarantined record renders fatal block and NEVER mounts <Slot />', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();

  const tombstone = {
    status: 'QUARANTINED',
    schemaVersion: 1,
    backupKey: 'finflow_quarantine_test',
    quarantinedAt: 1700000000000,
    reason: 'CORRUPT_SCHEMA_TAMPERING'
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(tombstone));
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await FinancialRecoveryStorage.initializeOnAppStartup();

  const html = await renderRoot();
  assert.ok(
    html.includes('security-fatal-block'),
    'Must render FailClosedSecurityBlockScreen'
  );
  assert.ok(html.includes('Security Lock Active'));
  assert.ok(html.includes('CORRUPT_SCHEMA_TAMPERING'));
  assert.equal(
    html.includes('actionable-slot'),
    false,
    '<Slot /> must NEVER mount during fatal block'
  );
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Root Layout Integration 6: SecureStore read failure renders fatal block and NEVER mounts <Slot />', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  mockStore.getItemHandler = async () => {
    throw new Error('OS Keystore daemon unreachable');
  };
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await FinancialRecoveryStorage.initializeOnAppStartup();

  const html = await renderRoot();
  assert.ok(
    html.includes('security-fatal-block'),
    'Must fail closed on keystore read failure'
  );
  assert.ok(html.includes('KEYSTORE_READ_FAILURE'));
  assert.equal(html.includes('actionable-slot'), false);
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});
