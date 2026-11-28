import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuthStore } from '../src/stores/auth-store.js';
import { usePreferencesStore } from '../src/stores/preferences-store.js';
import { useWizardStore } from '../src/stores/wizard-store.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('useAuthStore: Session lifecycle management', async () => {
  await TokenStorage.clearTokens();

  // Initial state check
  const store = useAuthStore.getState();
  assert.equal(store.isAuthenticated, false);
  assert.equal(store.user, null);

  // Set active session
  await store.setSession(
    { id: 'usr_1', email: 'alice@finflow.local', fullName: 'Alice L.' },
    { accessToken: 'acc_token_1', refreshToken: 'ref_token_1' }
  );

  const activeStore = useAuthStore.getState();
  assert.equal(activeStore.isAuthenticated, true);
  assert.equal(activeStore.user?.email, 'alice@finflow.local');
  assert.equal(await TokenStorage.getAccessToken(), 'acc_token_1');
  assert.equal(await TokenStorage.getRefreshToken(), 'ref_token_1');

  // Logout clears state and tokens
  await activeStore.logout();
  const loggedOutStore = useAuthStore.getState();
  assert.equal(loggedOutStore.isAuthenticated, false);
  assert.equal(loggedOutStore.user, null);
  assert.equal(await TokenStorage.getAccessToken(), null);
});

test('usePreferencesStore: Updates device preferences and currency view', () => {
  const store = usePreferencesStore.getState();
  assert.equal(store.activeCurrency, 'USD');
  assert.equal(store.biometricsEnabled, false);

  store.setActiveCurrency('EUR');
  assert.equal(usePreferencesStore.getState().activeCurrency, 'EUR');

  store.setBiometricsEnabled(true);
  assert.equal(usePreferencesStore.getState().biometricsEnabled, true);

  store.setTheme('dark');
  assert.equal(usePreferencesStore.getState().theme, 'dark');
});

test('useWizardStore: Drafts transfer state and preserves idempotency key across steps', () => {
  const store = useWizardStore.getState();
  store.resetWizard();

  assert.equal(store.beneficiaryId, null);
  assert.equal(store.idempotencyKey, null);

  // Step 1: Select beneficiary
  store.setBeneficiary('ben_999', 'USD');
  assert.equal(useWizardStore.getState().beneficiaryId, 'ben_999');

  // Step 2: Set amount
  store.setAmount('250.00', 25000n);
  assert.equal(useWizardStore.getState().amountInput, '250.00');
  assert.equal(useWizardStore.getState().amountCents, 25000n);

  // Step 3: Acquire Idempotency Key
  const key1 = store.acquireIdempotencyKey();
  const key2 = store.acquireIdempotencyKey();
  assert.equal(key1, key2); // Consistent across wizard re-renders

  // Reset clears draft and key
  store.resetWizard();
  assert.equal(useWizardStore.getState().beneficiaryId, null);
  assert.equal(useWizardStore.getState().idempotencyKey, null);
});
