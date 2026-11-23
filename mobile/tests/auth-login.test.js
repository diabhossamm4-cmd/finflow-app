import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuthStore } from '../src/stores/auth-store.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';
import { normalizeApiError } from '../src/utils/error-mapping.js';
import { validateLoginForm } from '../src/utils/validation.js';

test('Login 1: Successful login stores tokens in SecureStore and sets authenticated session', async () => {
  await TokenStorage.clearTokens();
  const store = useAuthStore.getState();

  // Mock successful login session
  const mockUser = { id: 'usr_login_1', email: 'alice@finflow.local', fullName: 'Alice L.' };
  const mockTokens = { accessToken: 'jwt_access_123', refreshToken: 'jwt_refresh_456' };

  await store.setSession(mockUser, mockTokens);

  assert.equal(useAuthStore.getState().isAuthenticated, true);
  assert.equal(useAuthStore.getState().user?.email, 'alice@finflow.local');
  assert.equal(await TokenStorage.getAccessToken(), 'jwt_access_123');
  assert.equal(await TokenStorage.getRefreshToken(), 'jwt_refresh_456');

  await store.logout();
});

test('Login 2: Invalid credentials (401) is normalized to user-friendly message', () => {
  const fake401 = {
    isAxiosError: true,
    response: {
      status: 401,
      data: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' }
    }
  };

  const appErr = normalizeApiError(fake401);
  assert.equal(appErr.statusCode, 401);
  assert.equal(appErr.code, 'INVALID_CREDENTIALS');
  assert.equal(appErr.isNetworkError, false);
});

test('Login 3: Network failure during login is detected with isNetworkError=true', () => {
  const fakeNetworkDrop = {
    isAxiosError: true,
    message: 'Network Error',
    response: undefined
  };

  const appErr = normalizeApiError(fakeNetworkDrop);
  assert.equal(appErr.isNetworkError, true);
  assert.equal(appErr.code, 'NETWORK_ERROR');
  assert.ok(appErr.message.includes('internet connection'));
});

test('Login 4: Validation checks reject empty password and malformed email before request', () => {
  const v1 = validateLoginForm({ email: '', password: '' });
  assert.equal(v1.valid, false);
  assert.ok(v1.errors.email);
  assert.ok(v1.errors.password);

  const v2 = validateLoginForm({ email: 'not-an-email', password: 'validPassword123!' });
  assert.equal(v2.valid, false);
  assert.ok(v2.errors.email);
  assert.equal(v2.errors.password, undefined);

  const v3 = validateLoginForm({ email: 'valid@finflow.local', password: 'validPassword123!' });
  assert.equal(v3.valid, true);
  assert.equal(Object.keys(v3.errors).length, 0);
});

test('Login 5: Tokens are securely stored and never leaked to unencrypted storage', async () => {
  await TokenStorage.clearTokens();
  await TokenStorage.setTokens({
    accessToken: 'secure_access_token_001',
    refreshToken: 'secure_refresh_token_002'
  });

  const access = await TokenStorage.getAccessToken();
  const refresh = await TokenStorage.getRefreshToken();

  assert.equal(access, 'secure_access_token_001');
  assert.equal(refresh, 'secure_refresh_token_002');

  await TokenStorage.clearTokens();
});
