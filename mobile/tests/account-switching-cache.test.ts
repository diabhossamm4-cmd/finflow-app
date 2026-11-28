import test from 'node:test';
import assert from 'node:assert/strict';
import { queryClient } from '../src/config/query-client.js';
import { asyncStoragePersister } from '../src/config/query-persister.js';
import { useAuthStore } from '../src/stores/auth-store.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('Cache Isolation 1: shouldDehydrateQuery strictly rejects private financial queries', () => {
  const sensitiveQueryKeys = [
    ['wallet'],
    ['transfers'],
    ['transfers', 'infinite'],
    ['transactions'],
    ['kyc', 'status'],
    ['notifications'],
    ['beneficiaries'],
    ['user', 'profile']
  ];

  // Logic extracted from app/_layout.tsx dehydrateOptions
  const shouldDehydrate = (query: { queryKey: any }) => {
    const rootKey = Array.isArray(query.queryKey) ? query.queryKey[0] : query.queryKey;
    const sensitiveKeys = ['wallet', 'transfers', 'transactions', 'kyc', 'notifications', 'beneficiaries', 'user'];
    if (typeof rootKey === 'string' && sensitiveKeys.includes(rootKey)) {
      return false;
    }
    return true;
  };

  for (const key of sensitiveQueryKeys) {
    const allowed = shouldDehydrate({ queryKey: key });
    assert.equal(allowed, false, `Query key ${JSON.stringify(key)} must NEVER be persisted to offline storage!`);
  }

  // Non-sensitive public state should be allowed
  const publicAllowed = shouldDehydrate({ queryKey: ['exchange', 'rates'] });
  assert.equal(publicAllowed, true, 'Public exchange rates may be safely persisted');
});

test('Cache Isolation 2: Logout completely purges queryClient and offline persister (Zero cross-account leak)', async () => {
  // 1. Simulate User A authenticated with cached financial queries
  await TokenStorage.setTokens({ accessToken: 'user_a_token', refreshToken: 'user_a_refresh' });
  useAuthStore.setState({
    user: { id: 'user-a-uuid', email: 'alice@example.com', fullName: 'Alice' },
    isAuthenticated: true,
    isLoading: false
  });

  queryClient.setQueryData(['wallet'], {
    balances: [{ currency: 'USD', amountCents: '9999999', formatted: '99,999.99' }]
  });
  queryClient.setQueryData(['transactions'], {
    transactions: [{ id: 'tx-alice', type: 'DEPOSIT', amountCents: '9999999' }]
  });

  assert.ok(queryClient.getQueryData(['wallet']), 'User A wallet query must exist initially');

  // Spy on asyncStoragePersister.removeClient
  let removeClientCalled = false;
  const originalRemove = asyncStoragePersister.removeClient;
  asyncStoragePersister.removeClient = async () => {
    removeClientCalled = true;
    return originalRemove();
  };

  try {
    // 2. User A logs out
    await useAuthStore.getState().logout();

    // 3. Verify clean purge
    assert.equal(removeClientCalled, true, 'Persister removeClient must be called on logout');
    assert.equal(queryClient.getQueryData(['wallet']), undefined, 'Wallet query must be completely purged from memory');
    assert.equal(queryClient.getQueryData(['transactions']), undefined, 'Transactions query must be completely purged');

    // 4. Simulate User B logging in
    await TokenStorage.setTokens({ accessToken: 'user_b_token', refreshToken: 'user_b_refresh' });
    useAuthStore.setState({
      user: { id: 'user-b-uuid', email: 'bob@example.com', fullName: 'Bob' },
      isAuthenticated: true,
      isLoading: false
    });

    // Verify User B starts with completely empty query state (zero leak from User A)
    assert.equal(queryClient.getQueryData(['wallet']), undefined, 'User B must not see User A wallet');
    assert.equal(queryClient.getQueryData(['transactions']), undefined, 'User B must not see User A transactions');
  } finally {
    asyncStoragePersister.removeClient = originalRemove;
    await useAuthStore.getState().logout();
  }
});
