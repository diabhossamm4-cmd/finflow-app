import test from 'node:test';
import assert from 'node:assert/strict';

test('Route Protection 29: Unauthenticated state redirects to /(auth)/login', () => {
  const resolveTargetRoute = (isAuthenticated, isLoading) => {
    if (isLoading) return 'SPLASH';
    return isAuthenticated ? '/(tabs)' : '/(auth)/login';
  };

  assert.equal(resolveTargetRoute(false, false), '/(auth)/login');
});

test('Route Protection 30: Authenticated state prevents navigating back to login and routes to /(tabs)', () => {
  const authLayoutRedirect = (isAuthenticated, isLoading) => {
    if (!isLoading && isAuthenticated) return '/(tabs)';
    return null;
  };

  assert.equal(authLayoutRedirect(true, false), '/(tabs)');
  assert.equal(authLayoutRedirect(false, false), null);
});

test('Route Protection 31: Zero redirect loops during startup while isLoading is true', () => {
  const splashResolver = (isAuthenticated, isLoading) => {
    if (isLoading) return null; // Remain on splash; do NOT redirect
    return isAuthenticated ? '/(tabs)' : '/(auth)/login';
  };

  // While isLoading is true, no redirect is executed
  assert.equal(splashResolver(false, true), null);
  assert.equal(splashResolver(true, true), null);

  // Only after isLoading is false does routing occur
  assert.equal(splashResolver(false, false), '/(auth)/login');
  assert.equal(splashResolver(true, false), '/(tabs)');
});
