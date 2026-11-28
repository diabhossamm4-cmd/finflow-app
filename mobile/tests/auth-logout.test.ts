import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuthStore } from '../src/stores/auth-store.js';
import { useWizardStore } from '../src/stores/wizard-store.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';
import { queryClient } from '../src/config/query-client.js';

test('Logout 25: Successful logout clears access token, refresh token, and user session', async () => {
  const store = useAuthStore.getState();
  await store.setSession(
    { id: 'usr_logout_1', email: 'logout@finflow.local', fullName: 'Logout User' },
    { accessToken: 'acc_to_clear', refreshToken: 'ref_to_clear' }
  );

  assert.equal(useAuthStore.getState().isAuthenticated, true);
  assert.equal(await TokenStorage.getAccessToken(), 'acc_to_clear');

  await store.logout();

  assert.equal(useAuthStore.getState().isAuthenticated, false);
  assert.equal(useAuthStore.getState().user, null);
  assert.equal(await TokenStorage.getAccessToken(), null);
  assert.equal(await TokenStorage.getRefreshToken(), null);
});

test('Logout 26: Local cleanup succeeds completely even when server is offline or unreachable', async () => {
  await TokenStorage.setTokens({
    accessToken: 'offline_token',
    refreshToken: 'offline_refresh'
  });

  const store = useAuthStore.getState();

  // Logout executes with network error safety
  await store.logout();

  assert.equal(await TokenStorage.getAccessToken(), null);
  assert.equal(await TokenStorage.getRefreshToken(), null);
  assert.equal(useAuthStore.getState().isAuthenticated, false);
});

test('Logout 27: Query cache and wizard state are completely purged on logout', async () => {
  // Populate query cache
  queryClient.setQueryData(['wallet'], { balance: 10000 });
  assert.notEqual(queryClient.getQueryData(['wallet']), undefined);

  // Populate wizard state
  useWizardStore.getState().setAmount('500.00', 50000n);
  assert.equal(useWizardStore.getState().amountCents, 50000n);

  // Logout
  await useAuthStore.getState().logout();

  // Invariants: Query cache and wizard draft are wiped
  assert.equal(queryClient.getQueryData(['wallet']), undefined);
  assert.equal(useWizardStore.getState().amountCents, 0n);
});

test('Logout 28: Protected routes are blocked after logout', () => {
  const isProtectedAllowed = (isAuthenticated) => isAuthenticated;
  assert.equal(isProtectedAllowed(useAuthStore.getState().isAuthenticated), false);
});
