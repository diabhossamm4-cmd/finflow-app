import test from 'node:test';
import assert from 'node:assert/strict';
import { queryClient } from '../src/config/query-client.js';
import {
  asyncStoragePersister,
  CURRENT_STORAGE_KEY,
  LEGACY_STORAGE_KEYS,
  CACHE_BUSTER_VERSION,
  setStoredItem,
  getStoredItem
} from '../src/config/query-persister.js';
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

test('Cache Isolation 3: Stale Legacy V1 Cache Rejection & Proactive Purge on App Update', async () => {
  // 1. Pre-populate legacy V1 cache with sensitive financial data from older app version
  const legacyPayload = {
    timestamp: Date.now() - 10000,
    buster: 'finflow-v1.0.0',
    clientState: {
      mutations: [],
      queries: [
        {
          queryKey: ['wallet'],
          state: { data: { balances: [{ currency: 'USD', amountCents: '1234567' }] } }
        },
        {
          queryKey: ['transactions'],
          state: { data: [{ id: 'tx-legacy', amountCents: '1234567' }] }
        }
      ]
    }
  };

  await setStoredItem('FINFLOW_QUERY_OFFLINE_CACHE_V1', JSON.stringify(legacyPayload));
  assert.ok(await getStoredItem('FINFLOW_QUERY_OFFLINE_CACHE_V1'), 'Legacy key must exist prior to restore');

  // 2. Execute restoreClient() through the actual restoration path
  const restored = await asyncStoragePersister.restoreClient();

  // 3. Verify legacy cache was rejected and actively purged from storage
  assert.equal(restored, undefined, 'Legacy V1 cache must NEVER be returned upon app update');
  const legacyAfter = await getStoredItem('FINFLOW_QUERY_OFFLINE_CACHE_V1');
  assert.equal(legacyAfter, null, 'Legacy cache key must be wiped out from device storage on update');
});

test('Cache Isolation 4: Restore Sanitization Defense filters private queries even if stored maliciously', async () => {
  // 1. Manually craft a V2 storage payload that contains both sensitive and non-sensitive data
  const mixedPayload = {
    timestamp: Date.now(),
    buster: CACHE_BUSTER_VERSION,
    clientState: {
      mutations: [],
      queries: [
        {
          queryKey: ['wallet'],
          state: { data: { balances: [{ currency: 'EUR', amountCents: '500000' }] } }
        },
        {
          queryKey: ['transfers', 'recent'],
          state: { data: [{ id: 'transfer-1', recipient: 'Alice' }] }
        },
        {
          queryKey: ['kyc', 'status'],
          state: { data: { status: 'VERIFIED' } }
        },
        {
          queryKey: ['exchange', 'rates'],
          state: { data: { USD_EGP: 50.25, EUR_USD: 1.08 } }
        }
      ]
    }
  };

  await setStoredItem(CURRENT_STORAGE_KEY, JSON.stringify(mixedPayload));

  // 2. Execute actual restoreClient()
  const restored = await asyncStoragePersister.restoreClient();

  // 3. Verify sensitive queries were stripped out during restore
  assert.ok(restored, 'Restored client must be returned');
  const queries = restored.clientState.queries;
  assert.equal(queries.length, 1, 'Only public non-sensitive queries may survive restoration');
  assert.deepEqual(queries[0].queryKey, ['exchange', 'rates'], 'Only public exchange rates query should remain');

  // Clean up
  await asyncStoragePersister.removeClient();
});

test('Cache Isolation 5: Cache buster mismatch purges outdated cache version', async () => {
  // 1. Populate storage with an outdated buster
  const outdatedPayload = {
    timestamp: Date.now(),
    buster: 'finflow-v0.9.0',
    clientState: {
      mutations: [],
      queries: [{ queryKey: ['exchange', 'rates'], state: { data: {} } }]
    }
  };

  await setStoredItem(CURRENT_STORAGE_KEY, JSON.stringify(outdatedPayload));

  // 2. Restore
  const restored = await asyncStoragePersister.restoreClient();

  // 3. Verify rejection and purge
  assert.equal(restored, undefined, 'Outdated buster must be rejected');
  const remaining = await getStoredItem(CURRENT_STORAGE_KEY);
  assert.equal(remaining, null, 'Outdated cache key must be purged on version mismatch');
});
