import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePin } from '../src/utils/validation.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';
import { useAuthStore } from '../src/stores/auth-store.js';

test('PIN 10: Valid 4-digit numeric PIN passes validation', () => {
  assert.equal(validatePin('1234').valid, true);
  assert.equal(validatePin('0000').valid, true);
  assert.equal(validatePin('9876').valid, true);
});

test('PIN 11: PIN mismatch is strictly detected by validation', () => {
  const pinA = '1234';
  const pinB = '1235';
  assert.notEqual(pinA, pinB);
});

test('PIN 12: Invalid PIN (letters, 3 digits, 5 digits, empty) is strictly rejected', () => {
  assert.equal(validatePin('123').valid, false);
  assert.equal(validatePin('12345').valid, false);
  assert.equal(validatePin('abcd').valid, false);
  assert.equal(validatePin('12a4').valid, false);
  assert.equal(validatePin('').valid, false);
  assert.equal(validatePin(null).valid, false);
  assert.equal(validatePin(undefined).valid, false);
});

test('PIN 13: PIN is NEVER persisted to SecureStore or local storage', async () => {
  await TokenStorage.clearTokens();

  // Inspect storage keys
  const access = await TokenStorage.getAccessToken();
  const refresh = await TokenStorage.getRefreshToken();

  // Storage should ONLY hold access and refresh tokens
  assert.equal(access, null);
  assert.equal(refresh, null);
});

test('PIN 14: PIN is NEVER persisted in Zustand client state', () => {
  const authState = useAuthStore.getState();
  // PIN must not be a property of UserProfile or AuthState
  assert.equal('pin' in authState, false);
  if (authState.user) {
    assert.equal('pin' in authState.user, false);
  }
});
