import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import Module from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');

// Map native React Native to react-native-web for Node runtime execution
const originalRequire = Module.prototype.require;
Module.prototype.require = function (requestPath) {
  if (requestPath === 'react-native') {
    return originalRequire.call(this, 'react-native-web');
  }
  if (requestPath === 'react-native-safe-area-context') {
    return {
      SafeAreaProvider: ({ children }) =>
        React.createElement('div', { 'data-testid': 'safe-area-provider' }, children),
      useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 })
    };
  }
  if (requestPath === 'expo-status-bar') {
    return { StatusBar: () => null };
  }
  if (requestPath.endsWith('.css')) {
    return {};
  }
  return originalRequire.apply(this, arguments);
};

// In-memory mock store
class MockSecureStore {
  constructor() {
    this.storage = new Map();
    this.failGetItem = false;
  }

  async getItemAsync(key) {
    if (this.failGetItem) {
      throw new Error('Hardware Keystore hardware failure (simulated)');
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
    this.failGetItem = false;
  }
}

const mockStore = new MockSecureStore();

test('Security Hardening 1: PrivacyShieldOverlay renders clean shield with testID', async () => {
  const { PrivacyShieldOverlay } = await import(
    '../src/components/security/PrivacyShieldOverlay.js'
  );
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(PrivacyShieldOverlay, { testID: 'privacy-shield-overlay' })
  );
  assert.ok(html.includes('FinFlow Security Shield'));
  assert.ok(html.includes('Sensitive financial details are protected'));
});

test('Security Hardening 2: Source Code Audit - Zero PIN persistence across SecureStore and LocalStorage', () => {
  const servicesDir = path.join(mobileRoot, 'src', 'services');
  const storesDir = path.join(mobileRoot, 'src', 'stores');

  const checkFilesForPinStorage = (dir) => {
    const files = fs.readdirSync(dir, { recursive: true });
    for (const file of files) {
      if (typeof file === 'string' && (file.endsWith('.ts') || file.endsWith('.tsx'))) {
        const fullPath = path.join(dir, file);
        const content = fs.readFileSync(fullPath, 'utf8');

        // Regex ensuring PIN is never passed as key or direct argument to setItemAsync / setItem
        const pinStorageCall = /(?:setItemAsync|setItem)\s*\(\s*[^,]*\bpin\b/i;
        assert.equal(
          pinStorageCall.test(content),
          false,
          `File ${file} must not pass PIN directly to setItemAsync or setItem`
        );
      }
    }
  };

  checkFilesForPinStorage(servicesDir);
  checkFilesForPinStorage(storesDir);
});

test('Security Hardening 3: Source Code Audit - Zero console.log leakage of PIN values', () => {
  const srcDir = path.join(mobileRoot, 'src');
  const files = fs.readdirSync(srcDir, { recursive: true });

  for (const file of files) {
    if (typeof file === 'string' && (file.endsWith('.ts') || file.endsWith('.tsx'))) {
      const fullPath = path.join(srcDir, file);
      const content = fs.readFileSync(fullPath, 'utf8');

      // Check regex for console.log/info/debug/warn outputting PIN
      const pinLogRegex = /console\.(log|info|debug|warn)\([^)]*pin[^)]*\)/i;
      assert.equal(
        pinLogRegex.test(content),
        false,
        `File ${file} must NEVER log PIN to console`
      );
    }
  }
});

test('Security Hardening 4: Source Code Audit - Zero PIN parameter passing via URL searchParams or routes', () => {
  const appDir = path.join(mobileRoot, 'app');
  const files = fs.readdirSync(appDir, { recursive: true });

  for (const file of files) {
    if (typeof file === 'string' && (file.endsWith('.ts') || file.endsWith('.tsx'))) {
      const fullPath = path.join(appDir, file);
      const content = fs.readFileSync(fullPath, 'utf8');

      // Verify router.push or router.replace never contains pin in query/params
      const pinParamRegex = /router\.(push|replace)\([^)]*pin/i;
      assert.equal(
        pinParamRegex.test(content),
        false,
        `File ${file} must NEVER pass PIN via routing navigation parameters`
      );
    }
  }
});

test('Security Hardening 5: Keystore Read Failure Fails Closed into Fatal Security Block', async () => {
  const { FinancialRecoveryStorage } = await import(
    '../src/services/storage/financial-recovery-storage.js'
  );

  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  FinancialRecoveryStorage.resetForTesting();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  mockStore.clear();

  // Simulate hardware Keystore corruption / read failure
  mockStore.failGetItem = true;

  const bootState = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(bootState.isInitialized, true);
  assert.equal(bootState.fatalBlock, true, 'Keystore failure MUST trigger fatalBlock');
  assert.equal(bootState.isLocked, true, 'Mutations MUST be locked on keystore failure');
  assert.ok(bootState.fatalReason?.includes('KEYSTORE'), 'Reason must indicate keystore failure');

  // Verify that any mutation attempt is strictly rejected
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);

  // Clean up
  FinancialRecoveryStorage.resetForTesting();
  mockStore.clear();
});
