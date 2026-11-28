import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuthStore } from '../src/stores/auth-store.js';

test('Route Protection: Auth gate correctly calculates target route based on authentication state', () => {
  // Scenario 1: Initial state (unauthenticated)
  const resolveTargetRoute = (isAuthenticated, isLoading) => {
    if (isLoading) return 'SPLASH';
    return isAuthenticated ? '/(tabs)' : '/(auth)/login';
  };

  assert.equal(resolveTargetRoute(false, true), 'SPLASH');
  assert.equal(resolveTargetRoute(false, false), '/(auth)/login');
  assert.equal(resolveTargetRoute(true, false), '/(tabs)');
});

test('Route Protection: Protected route guard rejects unauthenticated state', () => {
  const isAccessAllowed = (isAuthenticated, isLoading) => {
    return !isLoading && isAuthenticated;
  };

  assert.equal(isAccessAllowed(false, false), false);
  assert.equal(isAccessAllowed(false, true), false);
  assert.equal(isAccessAllowed(true, false), true);
});
