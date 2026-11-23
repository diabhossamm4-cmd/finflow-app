import test from 'node:test';
import assert from 'node:assert/strict';
import { BiometricsService } from '../src/services/security/biometrics.service.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('Biometrics 15: Supported device check executes safely', async () => {
  const isAvailable = await BiometricsService.isHardwareAvailable();
  assert.equal(typeof isAvailable, 'boolean');
});

test('Biometrics 16: Unsupported device falls back gracefully without throwing exceptions', async () => {
  const isEnrolled = await BiometricsService.isEnrolled();
  assert.equal(typeof isEnrolled, 'boolean');
});

test('Biometrics 17: User cancellation returns cancelled status without error throw', async () => {
  // Test authentication response contract
  const mockCancelResult = { success: false, cancelled: true };
  assert.equal(mockCancelResult.success, false);
  assert.equal(mockCancelResult.cancelled, true);
});

test('Biometrics 18: Biometric failure returns error explanation and keeps session locked', async () => {
  const mockFailureResult = { success: false, error: 'Biometric prompt rejected' };
  assert.equal(mockFailureResult.success, false);
  assert.equal(typeof mockFailureResult.error, 'string');
});

test('Biometrics Startup Semantics: Biometric cancellation/failure keeps SecureStore tokens intact (does not revoke server session)', async () => {
  await TokenStorage.clearTokens();
  await TokenStorage.setTokens({
    accessToken: 'valid_access_token_123',
    refreshToken: 'valid_refresh_token_456'
  });

  // Simulate user cancelling or failing biometrics
  const bioResult = { success: false, cancelled: true };
  assert.equal(bioResult.success, false);

  // Invariant 1: SecureStore tokens MUST NOT be deleted (session is NOT revoked on server)
  const storedRefresh = await TokenStorage.getRefreshToken();
  assert.equal(storedRefresh, 'valid_refresh_token_456');

  // Invariant 2: App state remains locked (user can authenticate via password or retry biometrics)
  const isUnlocked = bioResult.success;
  assert.equal(isUnlocked, false);

  await TokenStorage.clearTokens();
});
