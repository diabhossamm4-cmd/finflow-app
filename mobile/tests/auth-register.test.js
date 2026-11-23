import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuthStore } from '../src/stores/auth-store.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';
import { validateRegisterForm } from '../src/utils/validation.js';
import { normalizeApiError } from '../src/utils/error-mapping.js';

test('Register 6: Successful registration sets session and marks user authenticated', async () => {
  await TokenStorage.clearTokens();
  const store = useAuthStore.getState();

  const mockNewUser = { id: 'usr_new_99', email: 'bob@finflow.local', fullName: 'Bob Recipient' };
  const mockTokens = { accessToken: 'jwt_new_acc', refreshToken: 'jwt_new_ref' };

  await store.setSession(mockNewUser, mockTokens);

  assert.equal(useAuthStore.getState().isAuthenticated, true);
  assert.equal(useAuthStore.getState().user?.fullName, 'Bob Recipient');
  assert.equal(await TokenStorage.getAccessToken(), 'jwt_new_acc');

  await store.logout();
});

test('Register 7: Validation failure strictly rejects invalid passwords and names', () => {
  // Too short password
  const r1 = validateRegisterForm({
    fullName: 'Bob',
    email: 'bob@finflow.local',
    password: 'short',
    confirmPassword: 'short',
    pin: '1234',
    confirmPin: '1234'
  });
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.password?.includes('at least 8 characters'));

  // Missing special char / number
  const r2 = validateRegisterForm({
    fullName: 'Bob',
    email: 'bob@finflow.local',
    password: 'passwordWithoutNumberOrSpecial',
    confirmPassword: 'passwordWithoutNumberOrSpecial',
    pin: '1234',
    confirmPin: '1234'
  });
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.password?.includes('uppercase, lowercase, a number, and a symbol'));

  // Password mismatch
  const r3 = validateRegisterForm({
    fullName: 'Bob',
    email: 'bob@finflow.local',
    password: 'StrongP@ssw0rd2026!',
    confirmPassword: 'DifferentP@ssw0rd2026!',
    pin: '1234',
    confirmPin: '1234'
  });
  assert.equal(r3.valid, false);
  assert.equal(r3.errors.confirmPassword, 'Passwords do not match');

  // Valid payload
  const r4 = validateRegisterForm({
    fullName: 'Robert California',
    email: 'robert@finflow.local',
    password: 'StrongP@ssw0rd2026!',
    confirmPassword: 'StrongP@ssw0rd2026!',
    pin: '1234',
    confirmPin: '1234'
  });
  assert.equal(r4.valid, true);
});

test('Register 8: Existing account conflict (409) is normalized cleanly', () => {
  const fake409Conflict = {
    isAxiosError: true,
    response: {
      status: 409,
      data: { code: 'CONFLICT', message: 'User with this email already exists' }
    }
  };

  const appErr = normalizeApiError(fake409Conflict);
  assert.equal(appErr.statusCode, 409);
  assert.equal(appErr.code, 'CONFLICT');
  assert.ok(appErr.message.includes('already exists'));
});

test('Register 9: Network failure during registration reports clean network error', () => {
  const fakeNetErr = {
    isAxiosError: true,
    message: 'Network Error',
    response: undefined
  };

  const appErr = normalizeApiError(fakeNetErr);
  assert.equal(appErr.isNetworkError, true);
  assert.equal(appErr.code, 'NETWORK_ERROR');
});
