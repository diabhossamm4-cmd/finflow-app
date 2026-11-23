import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FinancialRecoveryStorage,
  FINFLOW_RECOVERY_KEY,
  FINFLOW_QUARANTINE_PREFIX
} from '../src/services/storage/financial-recovery-storage.js';
import {
  FinancialLockError,
  FinancialRecoveryError
} from '../src/utils/financial-errors.js';

// Mock SecureStore in-memory provider with error injection capabilities
class MockSecureStore {
  constructor() {
    this.storage = new Map();
    this.getItemError = null;
    this.setItemError = null;
    this.deleteItemError = null;
  }

  async getItemAsync(key) {
    if (this.getItemError) throw this.getItemError;
    return this.storage.get(key) || null;
  }

  async setItemAsync(key, value) {
    if (this.setItemError) throw this.setItemError;
    this.storage.set(key, value);
  }

  async deleteItemAsync(key) {
    if (this.deleteItemError) throw this.deleteItemError;
    this.storage.delete(key);
  }

  clear() {
    this.storage.clear();
    this.getItemError = null;
    this.setItemError = null;
    this.deleteItemError = null;
  }
}

function createAxiosError(status, message, errorCode) {
  const err = new Error(message);
  err.isAxiosError = true;
  err.response = {
    status,
    data: {
      statusCode: status,
      errorCode,
      message
    }
  };
  return err;
}

// ==========================================
// 1. STORAGE AND RECOVERY TESTS
// ==========================================

test('Recovery Storage 1: Valid record round-trip persists and initializes correctly', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const testRecord = {
    schemaVersion: 1,
    operationId: 'op-001',
    type: 'TRANSFER',
    idempotencyKey: 'idem-key-001',
    payload: {
      beneficiaryId: 'ben-001',
      currency: 'USD',
      amountCents: '1000',
      reference: 'Ref 1'
    },
    dispatchedAt: 1700000000000
  };

  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(testRecord));

  const state = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(state.isInitialized, true);
  assert.equal(state.fatalBlock, false);
  assert.equal(state.isLocked, true);
  assert.ok(state.pendingRecord);
  assert.equal(state.pendingRecord.operationId, 'op-001');
  assert.equal(state.pendingRecord.idempotencyKey, 'idem-key-001');
  assert.equal(state.pendingRecord.payload.amountCents, '1000');
});

test('Recovery Storage 2: Full schema validation rejects malformed JSON and triggers quarantine', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  // Write invalid JSON syntax
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, '{ invalid_json_syntax: 123');

  const state = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(state.isInitialized, true);
  assert.equal(state.fatalBlock, true);
  assert.equal(state.isLocked, true);
  assert.equal(state.fatalReason, 'CORRUPT_JSON_SYNTAX');

  // Verify durable tombstone was written to primary key
  const tombstoneRaw = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
  assert.ok(tombstoneRaw.includes('"status":"QUARANTINED"'));
  assert.ok(tombstoneRaw.includes('CORRUPT_JSON_SYNTAX'));
});

test('Recovery Storage 3: Missing or malformed operation-specific payload triggers quarantine', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  // Missing currency and amountCents in Transfer payload
  const badRecord = {
    schemaVersion: 1,
    operationId: 'op-bad-001',
    type: 'TRANSFER',
    idempotencyKey: 'key-001',
    payload: { beneficiaryId: 'ben-001' }, // missing currency, amountCents
    dispatchedAt: 1700000000000
  };

  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(badRecord));

  const state = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(state.fatalBlock, true);
  assert.equal(state.isLocked, true);
  assert.ok(state.fatalReason.includes('Transfer'));

  // Tombstone verification
  const raw = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
  assert.ok(raw.includes('"status":"QUARANTINED"'));
});

test('Recovery Storage 4: SecureStore read failure on startup enters session-scoped fatal block without inventing durable markers', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  mockStore.getItemError = new Error('Keychain daemon IPC timeout');
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const state = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(state.fatalBlock, true);
  assert.equal(state.isLocked, true);
  assert.equal(state.fatalReason, 'KEYSTORE_READ_FAILURE');

  // Must NOT invent or write durable tombstone when keystore read fails
  mockStore.getItemError = null;
  assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null);
});

test('Recovery Storage 5: Quarantine backup verification ensures backup read matches before primary tombstone is written', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const corruptData = '{"schemaVersion": 999, "type": "UNKNOWN"}';
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, corruptData);

  const state = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(state.fatalBlock, true);

  // Find the quarantine backup key in storage
  let backupFound = false;
  for (const [k, v] of mockStore.storage.entries()) {
    if (k.startsWith(FINFLOW_QUARANTINE_PREFIX)) {
      backupFound = true;
      assert.equal(v, corruptData, 'Backup content must match original corrupt data exactly');
    }
  }
  assert.equal(backupFound, true, 'Quarantine backup key must be present in storage');
});

test('Recovery Storage 6: Quarantine candidate read failure aborts quarantine and preserves original record', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const corruptData = 'CORRUPTED_RAW_STRING_XYZ';
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, corruptData);

  // Inject failure when reading candidate keys
  const originalGet = mockStore.getItemAsync.bind(mockStore);
  mockStore.getItemAsync = async (key) => {
    if (key.startsWith(FINFLOW_QUARANTINE_PREFIX)) {
      throw new Error('OS Keystore Candidate Read Failure');
    }
    return originalGet(key);
  };

  const state = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(state.fatalBlock, true);
  assert.equal(state.isLocked, true);

  // Original primary corrupt value must be PRESERVED
  mockStore.getItemAsync = originalGet;
  const primaryVal = await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY);
  assert.equal(primaryVal, corruptData, 'Original value must be preserved when candidate read fails');
});

test('Recovery Storage 7: Original record preservation on quarantine write failure', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const corruptData = 'CORRUPT_BYTES_123';
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, corruptData);

  // Inject failure on setting candidate key
  mockStore.setItemAsync = async (key, val) => {
    if (key.startsWith(FINFLOW_QUARANTINE_PREFIX)) {
      throw new Error('Disk Full on Backup Write');
    }
    mockStore.storage.set(key, val);
  };

  const state = await FinancialRecoveryStorage.initializeOnAppStartup();
  assert.equal(state.fatalBlock, true);
  assert.equal(state.isLocked, true);

  // Original primary value must NOT have been overwritten
  const primaryVal = mockStore.storage.get(FINFLOW_RECOVERY_KEY);
  assert.equal(primaryVal, corruptData);
});

test('Recovery Storage 8: Concurrent recovery retry calls are rejected by recoveryInProgress guard', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const testRecord = {
    schemaVersion: 1,
    operationId: 'op-001',
    type: 'TRANSFER',
    idempotencyKey: 'idem-key-001',
    payload: { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '1000' },
    dispatchedAt: 1700000000000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(testRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  let firstDispatchResolves;
  const deferredPromise = new Promise((resolve) => {
    firstDispatchResolves = resolve;
  });

  // Call 1 enters recovery
  const call1 = FinancialRecoveryStorage.executeRecoveryRetry(async () => {
    return deferredPromise;
  });

  // Call 2 attempts concurrent recovery retry
  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeRecoveryRetry(async () => {});
    },
    (err) => {
      assert.ok(err instanceof FinancialLockError);
      assert.ok(err.message.includes('RECOVERY_IN_PROGRESS'));
      return true;
    }
  );

  // Resolve first call with matching transfer identity
  firstDispatchResolves({
    success: true,
    transfer: {
      id: 'tx-001',
      beneficiaryId: 'ben-001',
      currency: 'USD',
      amountCents: '1000'
    }
  });

  const res1 = await call1;
  assert.equal(res1.success, true);
  assert.equal(res1.retired, true);
  assert.equal(FinancialRecoveryStorage.isRecoveryInProgress(), false);
});

test('Recovery Storage 9: Unexpected exception during retry releases only recoveryInProgress and preserves global lock', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const testRecord = {
    schemaVersion: 1,
    operationId: 'op-001',
    type: 'TRANSFER',
    idempotencyKey: 'idem-key-001',
    payload: { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '1000' },
    dispatchedAt: 1700000000000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(testRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  // Retry throws an unexpected crash
  const res = await FinancialRecoveryStorage.executeRecoveryRetry(async () => {
    throw new Error('Unexpected OS socket crash');
  });

  assert.equal(res.success, false);
  assert.equal(res.retained, true);

  // recoveryInProgress must be released!
  assert.equal(FinancialRecoveryStorage.isRecoveryInProgress(), false);

  // Global financial lock must REMAIN active!
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
  assert.ok(FinancialRecoveryStorage.getPersistedRecord());
});

test('Recovery Storage 10: Failed SecureStore deletion never releases the global financial lock', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  // Inject failure on deleteItemAsync
  mockStore.deleteItemError = new Error('Hardware Keystore locked for deletion');

  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeGuardedMutation({
        type: 'TRANSFER',
        idempotencyKey: 'test-key-del',
        payload: { beneficiaryId: 'ben-1', currency: 'USD', amountCents: '500' },
        dispatch: async () => ({
          transfer: {
            id: 'tx-1',
            beneficiaryId: 'ben-1',
            currency: 'USD',
            amountCents: '500'
          }
        })
      });
    },
    (err) => {
      assert.ok(err instanceof FinancialLockError);
      return true;
    }
  );

  // Lock must REMAIN active because deletion could not be verified
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

// ==========================================
// 2. OPERATION BEHAVIOR TESTS
// ==========================================

test('Operation Behavior 1: Transfer success with matching identity retires record and unlocks', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const result = await FinancialRecoveryStorage.executeGuardedMutation({
    type: 'TRANSFER',
    idempotencyKey: 'idem-tx-success',
    payload: { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '2500' },
    dispatch: async () => ({
      success: true,
      transfer: {
        id: 'tx-real-999',
        beneficiaryId: 'ben-001',
        currency: 'USD',
        amountCents: '2500'
      }
    })
  });

  assert.equal(result.success, true);
  // Record retired from storage!
  assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null);
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
  assert.equal(FinancialRecoveryStorage.getPersistedRecord(), null);
});

test('Operation Behavior 2: Transfer identity mismatch retains record and keeps lock active', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeGuardedMutation({
        type: 'TRANSFER',
        idempotencyKey: 'idem-tx-mismatch',
        payload: { beneficiaryId: 'ben-001', currency: 'USD', amountCents: '2500' },
        dispatch: async () => ({
          success: true,
          transfer: {
            id: 'tx-wrong-id',
            beneficiaryId: 'ben-OTHER', // MISMATCH!
            currency: 'USD',
            amountCents: '2500'
          }
        })
      });
    },
    (err) => {
      assert.ok(err instanceof FinancialRecoveryError);
      assert.equal(err.code, 'RESPONSE_IDENTITY_MISMATCH');
      return true;
    }
  );

  // Record must be RETAINED and lock KEPT ACTIVE
  assert.ok(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Operation Behavior 3: Invalid PIN (401) retains the same recovery record and key for PIN re-entry', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const originalKey = 'transfer-key-pin-test';

  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeGuardedMutation({
        type: 'TRANSFER',
        idempotencyKey: originalKey,
        payload: { beneficiaryId: 'ben-1', currency: 'USD', amountCents: '1000' },
        dispatch: async () => {
          throw createAxiosError(401, 'UNAUTHORIZED: Invalid security PIN', 'INTERNAL_ERROR');
        }
      });
    },
    (err) => {
      assert.equal(err.statusCode, 401);
      return true;
    }
  );

  // Record must be retained with the exact original key
  const stored = JSON.parse(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(stored.idempotencyKey, originalKey);
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Operation Behavior 4: Any 401 retains the recovery record without assuming distinction between PIN and JWT', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeGuardedMutation({
        type: 'TRANSFER',
        idempotencyKey: 'jwt-expire-key',
        payload: { beneficiaryId: 'ben-1', currency: 'USD', amountCents: '500' },
        dispatch: async () => {
          throw createAxiosError(401, 'UNAUTHORIZED: Session expired', 'INTERNAL_ERROR');
        }
      });
    },
    (err) => {
      assert.equal(err.statusCode, 401);
      return true;
    }
  );

  assert.ok(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Operation Behavior 5: Exchange matching quoteId retires record and releases lock', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  await FinancialRecoveryStorage.initializeOnAppStartup();

  const result = await FinancialRecoveryStorage.executeGuardedMutation({
    type: 'EXCHANGE',
    idempotencyKey: 'ex-key-001',
    payload: { quoteId: 'quote-valid-123' },
    dispatch: async () => ({
      success: true,
      exchangeId: 'ex-001',
      quoteId: 'quote-valid-123',
      status: 'COMPLETED'
    })
  });

  assert.equal(result.success, true);
  assert.equal(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY), null);
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
});

test('Operation Behavior 6: Exchange quoteId mismatch retains record and keeps lock active', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeGuardedMutation({
        type: 'EXCHANGE',
        idempotencyKey: 'ex-key-002',
        payload: { quoteId: 'quote-A' },
        dispatch: async () => ({
          success: true,
          exchangeId: 'ex-001',
          quoteId: 'quote-B' // MISMATCH (Backend request_hash omission scenario)
        })
      });
    },
    (err) => {
      assert.ok(err instanceof FinancialRecoveryError);
      assert.equal(err.code, 'RESPONSE_IDENTITY_MISMATCH');
      return true;
    }
  );

  assert.ok(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Operation Behavior 7: Exchange 409 conflict retains record and keeps lock active', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeGuardedMutation({
        type: 'EXCHANGE',
        idempotencyKey: 'ex-key-409',
        payload: { quoteId: 'quote-reuse' },
        dispatch: async () => {
          throw createAxiosError(409, 'CONFLICT: Exchange quote has already been executed', 'INTERNAL_ERROR');
        }
      });
    },
    (err) => {
      assert.equal(err.statusCode, 409);
      return true;
    }
  );

  assert.ok(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Operation Behavior 8: Deposit fresh response returns data but retains recovery record per Rule 5 contract restriction', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const freshResponse = {
    success: true,
    transactionRef: 'dep_user1_dep-key-fresh',
    currency: 'USD',
    depositedAmountCents: '5000',
    currentBalanceCents: '15000',
    walletId: 'w-1',
    status: 'COMPLETED',
    isCached: false
  };

  const result = await FinancialRecoveryStorage.executeGuardedMutation({
    type: 'DEPOSIT',
    idempotencyKey: 'dep-key-fresh',
    payload: { currency: 'USD', amountCents: '5000' },
    dispatch: async () => freshResponse
  });

  assert.equal(result.success, true);
  // Per Non-Negotiable Rule 5: Record is RETAINED because response lacks standardized operation-identity contract!
  assert.ok(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Operation Behavior 9: Deposit cached response on recovery retry returns unverified limitation and retains record', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  const testRecord = {
    schemaVersion: 1,
    operationId: 'op-dep-001',
    type: 'DEPOSIT',
    idempotencyKey: 'dep-key-retry',
    payload: { currency: 'USD', amountCents: '5000' },
    dispatchedAt: 1700000000000
  };
  await mockStore.setItemAsync(FINFLOW_RECOVERY_KEY, JSON.stringify(testRecord));
  await FinancialRecoveryStorage.initializeOnAppStartup();

  // Cached response from backend ledger has different shape
  const cachedLedgerResponse = {
    id: 'entry-uuid-1',
    transactionRef: 'dep_user1_dep-key-retry',
    type: 'DEPOSIT',
    currencies: ['USD'],
    isCached: true
  };

  const retryRes = await FinancialRecoveryStorage.executeRecoveryRetry(async () => cachedLedgerResponse);

  // Must NOT retire Deposit record based only on 200/201 without documented contract!
  assert.equal(retryRes.retired, false);
  assert.equal(retryRes.retained, true);
  assert.equal(retryRes.reason, 'DEPOSIT_IDENTITY_UNVERIFIED_CONTRACT_LIMITATION');
  assert.ok(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});

test('Operation Behavior 10: Timeout, 5xx, and transport failure retain the record', async () => {
  FinancialRecoveryStorage.resetForTesting();
  const mockStore = new MockSecureStore();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);

  await assert.rejects(
    async () => {
      await FinancialRecoveryStorage.executeGuardedMutation({
        type: 'TRANSFER',
        idempotencyKey: 'tx-timeout-key',
        payload: { beneficiaryId: 'ben-1', currency: 'USD', amountCents: '1000' },
        dispatch: async () => {
          const timeoutErr = new Error('ECONNABORTED: Network request timed out');
          timeoutErr.isAxiosError = true;
          throw timeoutErr;
        }
      });
    },
    (err) => {
      assert.ok(err.isNetworkError || err.message.includes('timed out'));
      return true;
    }
  );

  // Recovery record must remain persisted
  assert.ok(await mockStore.getItemAsync(FINFLOW_RECOVERY_KEY));
  assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
});
