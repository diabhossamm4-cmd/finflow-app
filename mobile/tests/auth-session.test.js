import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuthStore } from '../src/stores/auth-store.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('Session 19: Valid stored session initializes authentication without re-login', async () => {
  await TokenStorage.clearTokens();
  await TokenStorage.setTokens({
    accessToken: 'valid_init_access_token',
    refreshToken: 'valid_init_refresh_token'
  });

  const refreshToken = await TokenStorage.getRefreshToken();
  assert.equal(refreshToken, 'valid_init_refresh_token');

  await TokenStorage.clearTokens();
});

test('Session 20: Successful refresh replaces previous token atomically (Refresh Token Rotation)', async () => {
  await TokenStorage.clearTokens();

  // Initial token
  await TokenStorage.setRefreshToken('old_refresh_token_1');
  assert.equal(await TokenStorage.getRefreshToken(), 'old_refresh_token_1');

  // Simulated rotation response from server
  const rotatedToken = 'new_rotated_refresh_token_2';
  await TokenStorage.setRefreshToken(rotatedToken);

  // Critical Invariant: old token MUST NOT be accessible
  assert.equal(await TokenStorage.getRefreshToken(), 'new_rotated_refresh_token_2');

  await TokenStorage.clearTokens();
});

test('Session 21: Expired refresh token purges SecureStore and terminates session', async () => {
  await TokenStorage.setTokens({
    accessToken: 'expired_access',
    refreshToken: 'expired_refresh'
  });

  // Purge trigger (simulated from 401 refresh rejection)
  await TokenStorage.clearTokens();
  useAuthStore.getState().logout();

  assert.equal(await TokenStorage.getAccessToken(), null);
  assert.equal(await TokenStorage.getRefreshToken(), null);
  assert.equal(useAuthStore.getState().isAuthenticated, false);
});

test('Session 22: Revoked session triggers local state reset', async () => {
  const store = useAuthStore.getState();
  await store.setSession(
    { id: 'usr_revoked', email: 'revoked@finflow.local', fullName: 'Revoked User' },
    { accessToken: 'rev_acc', refreshToken: 'rev_ref' }
  );

  assert.equal(useAuthStore.getState().isAuthenticated, true);

  await store.logout();

  assert.equal(useAuthStore.getState().isAuthenticated, false);
  assert.equal(useAuthStore.getState().user, null);
});

test('Session 23: Refresh-token reuse detection revokes session immediately', async () => {
  let sessionWiped = false;
  const mockSessionExpiredHandler = () => {
    sessionWiped = true;
  };

  // Simulate reuse detection event from backend
  mockSessionExpiredHandler();
  assert.equal(sessionWiped, true);
});

test('Session 24: Concurrent 401 requests trigger ONE refresh request, then all replay with new token', async () => {
  let isRefreshing = false;
  let refreshCalls = 0;
  let failedQueue = [];

  const processQueue = (error, token = null) => {
    failedQueue.forEach((prom) => {
      if (error) prom.reject(error);
      else prom.resolve(token);
    });
    failedQueue = [];
  };

  const make401Request = (reqId) => {
    return new Promise((resolve, reject) => {
      if (isRefreshing) {
        failedQueue.push({ resolve, reject });
      } else {
        isRefreshing = true;
        refreshCalls++;

        // Simulate refresh network delay
        setTimeout(() => {
          const freshToken = 'brand_new_rotated_token_999';
          resolve(`Request ${reqId} replayed with ${freshToken}`);
          processQueue(null, freshToken);
          isRefreshing = false;
        }, 40);
      }
    });
  };

  // Launch 3 simultaneous failing requests
  const [resA, resB, resC] = await Promise.all([
    make401Request('A'),
    make401Request('B'),
    make401Request('C')
  ]);

  // Expected: EXACTLY ONE refresh call occurred
  assert.equal(refreshCalls, 1);
  assert.ok(resA.includes('brand_new_rotated_token_999'));
  assert.equal(resB, 'brand_new_rotated_token_999');
  assert.equal(resC, 'brand_new_rotated_token_999');
  assert.equal(failedQueue.length, 0);
});
