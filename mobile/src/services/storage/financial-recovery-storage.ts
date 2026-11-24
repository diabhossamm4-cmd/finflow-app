/**
 * FinFlow Phase 2 - Milestone 7: Durable Financial Recovery Storage
 * Implements hardware-backed idempotency persistence, Turn-0 synchronous mutation locking,
 * single-flight recovery retry guards, and fail-closed quarantine safety.
 */

import {
  PersistedRecoveryRecord,
  QuarantinedTombstone,
  RecoveryInitState,
  GuardedMutationConfig,
  RecoveryResult,
  SecureStoreAdapter,
  FinancialOperationType
} from '../../types/financial-recovery.types';
import {
  FinancialLockError,
  FinancialRecoveryError,
  FinancialQuarantineError,
  NetworkOfflineError
} from '../../utils/financial-errors';
import { normalizeApiError } from '../../utils/error-mapping';
import { NetworkConnectivity } from '../network/network-connectivity';
import { DEV_WEB_MODE } from '../../utils/platform';
import { WebStorageAdapter } from './web-storage-adapter';

export const FINFLOW_RECOVERY_KEY = 'finflow_unresolved_mutation_v1';
export const FINFLOW_QUARANTINE_PREFIX = 'finflow_quarantine_';

// Default in-memory store for Node test environments
const inMemoryStore = new Map<string, string>();

let NativeSecureStore: any = null;
try {
  NativeSecureStore = require('expo-secure-store');
} catch {
  NativeSecureStore = null;
}

const defaultSecureStoreAdapter: SecureStoreAdapter = {
  async getItemAsync(key: string, options?: any): Promise<string | null> {
    // DEV WEB MODE: Use localStorage via WebStorageAdapter
    if (DEV_WEB_MODE) {
      return WebStorageAdapter.getItemAsync(key, options);
    }
    if (NativeSecureStore && typeof NativeSecureStore.getItemAsync === 'function') {
      return NativeSecureStore.getItemAsync(key, options);
    }
    return inMemoryStore.get(key) || null;
  },

  async setItemAsync(key: string, value: string, options?: any): Promise<void> {
    // DEV WEB MODE: Use localStorage via WebStorageAdapter
    if (DEV_WEB_MODE) {
      await WebStorageAdapter.setItemAsync(key, value, options);
      return;
    }
    inMemoryStore.set(key, value);
    if (NativeSecureStore && typeof NativeSecureStore.setItemAsync === 'function') {
      await NativeSecureStore.setItemAsync(key, value, options);
    }
  },

  async deleteItemAsync(key: string, options?: any): Promise<void> {
    // DEV WEB MODE: Use localStorage via WebStorageAdapter
    if (DEV_WEB_MODE) {
      await WebStorageAdapter.deleteItemAsync(key, options);
      return;
    }
    inMemoryStore.delete(key);
    if (NativeSecureStore && typeof NativeSecureStore.deleteItemAsync === 'function') {
      await NativeSecureStore.deleteItemAsync(key, options);
    }
  }
};

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Validates the syntax and required fields of a persisted recovery record.
 */
function validateRecordStructure(record: any): { valid: boolean; reason?: string } {
  if (!record || typeof record !== 'object') {
    return { valid: false, reason: 'Record is not a valid object' };
  }
  if (record.schemaVersion !== 1) {
    return { valid: false, reason: `Unsupported schemaVersion: ${record.schemaVersion}` };
  }
  if (!record.operationId || typeof record.operationId !== 'string') {
    return { valid: false, reason: 'Missing or invalid operationId' };
  }
  if (!record.idempotencyKey || typeof record.idempotencyKey !== 'string') {
    return { valid: false, reason: 'Missing or invalid idempotencyKey' };
  }
  if (!['TRANSFER', 'DEPOSIT', 'EXCHANGE'].includes(record.type)) {
    return { valid: false, reason: `Invalid operation type: ${record.type}` };
  }
  if (!record.payload || typeof record.payload !== 'object') {
    return { valid: false, reason: 'Missing or invalid payload' };
  }
  if (!record.dispatchedAt || typeof record.dispatchedAt !== 'number') {
    return { valid: false, reason: 'Missing or invalid dispatchedAt' };
  }

  // Operation-specific required payload validation
  const p = record.payload;
  if (record.type === 'TRANSFER') {
    if (!p.beneficiaryId || typeof p.beneficiaryId !== 'string') {
      return { valid: false, reason: 'Transfer missing beneficiaryId' };
    }
    if (!p.currency || typeof p.currency !== 'string') {
      return { valid: false, reason: 'Transfer missing currency' };
    }
    if (!p.amountCents || typeof p.amountCents !== 'string' || !/^\d+$/.test(p.amountCents)) {
      return { valid: false, reason: 'Transfer invalid amountCents' };
    }
  } else if (record.type === 'DEPOSIT') {
    if (!p.currency || typeof p.currency !== 'string') {
      return { valid: false, reason: 'Deposit missing currency' };
    }
    if (!p.amountCents || typeof p.amountCents !== 'string' || !/^\d+$/.test(p.amountCents)) {
      return { valid: false, reason: 'Deposit invalid amountCents' };
    }
  } else if (record.type === 'EXCHANGE') {
    if (!p.quoteId || typeof p.quoteId !== 'string') {
      return { valid: false, reason: 'Exchange missing quoteId' };
    }
  }

  return { valid: true };
}

export class FinancialRecoveryStorage {
  private static store: SecureStoreAdapter = defaultSecureStoreAdapter;

  // In-memory synchronous locks and state
  private static isLocked: boolean = false;
  private static recoveryInProgress: boolean = false;
  private static fatalBlock: boolean = false;
  private static fatalReason: string | null = null;
  private static isInitialized: boolean = false;
  private static persistedRecoveryRecord: PersistedRecoveryRecord | null = null;

  private static listeners: Set<() => void> = new Set();

  /**
   * Injectable SecureStore adapter for test isolation and error simulation.
   */
  static setSecureStoreProvider(provider: SecureStoreAdapter | null): void {
    this.store = provider || defaultSecureStoreAdapter;
  }

  /**
   * Resets all in-memory lock state and in-memory storage (strictly for unit tests).
   */
  static resetForTesting(): void {
    this.isLocked = false;
    this.recoveryInProgress = false;
    this.fatalBlock = false;
    this.fatalReason = null;
    this.isInitialized = false;
    this.persistedRecoveryRecord = null;
    inMemoryStore.clear();
    this.store = defaultSecureStoreAdapter;
    this.notify();
  }

  static subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private static notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  static getLockState(): RecoveryInitState {
    return {
      isInitialized: this.isInitialized,
      fatalBlock: this.fatalBlock,
      fatalReason: this.fatalReason,
      isLocked: this.isLocked,
      pendingRecord: this.persistedRecoveryRecord
    };
  }

  static isMutationLocked(): boolean {
    return !this.isInitialized || this.isLocked || this.fatalBlock || this.persistedRecoveryRecord !== null;
  }

  static isRecoveryInProgress(): boolean {
    return this.recoveryInProgress;
  }

  static getPersistedRecord(): PersistedRecoveryRecord | null {
    return this.persistedRecoveryRecord;
  }

  /**
   * Startup Recovery Gate: Reads SecureStore on application boot before any route is mounted.
   */
  static async initializeOnAppStartup(): Promise<RecoveryInitState> {
    try {
      const rawVal = await this.store.getItemAsync(FINFLOW_RECOVERY_KEY);

      if (rawVal === null) {
        // Clean startup: zero pending operations
        this.isLocked = false;
        this.fatalBlock = false;
        this.fatalReason = null;
        this.persistedRecoveryRecord = null;
        this.isInitialized = true;
        this.notify();
        return this.getLockState();
      }

      // Check for existing Quarantined Tombstone
      if (rawVal.includes('"status":"QUARANTINED"')) {
        let tombstone: QuarantinedTombstone | null = null;
        try {
          tombstone = JSON.parse(rawVal);
        } catch {
          tombstone = null;
        }

        if (tombstone?.status === 'QUARANTINED') {
          this.isLocked = true;
          this.fatalBlock = true;
          this.fatalReason = tombstone.reason || 'QUARANTINED_TOMBSTONE';
          this.persistedRecoveryRecord = null;
          this.isInitialized = true;
          this.notify();
          return this.getLockState();
        }
      }

      // Attempt to parse recovery record
      let parsed: any = null;
      try {
        parsed = JSON.parse(rawVal);
      } catch (parseErr) {
        // Corrupted JSON -> quarantine
        await this.quarantineCorruptValue(rawVal, 'CORRUPT_JSON_SYNTAX');
        this.isLocked = true;
        this.fatalBlock = true;
        this.fatalReason = 'CORRUPT_JSON_SYNTAX';
        this.isInitialized = true;
        this.notify();
        return this.getLockState();
      }

      const structValidation = validateRecordStructure(parsed);
      if (!structValidation.valid) {
        await this.quarantineCorruptValue(rawVal, structValidation.reason || 'INVALID_SCHEMA');
        this.isLocked = true;
        this.fatalBlock = true;
        this.fatalReason = structValidation.reason || 'INVALID_SCHEMA';
        this.isInitialized = true;
        this.notify();
        return this.getLockState();
      }

      // Valid unresolved recovery record loaded!
      this.persistedRecoveryRecord = parsed as PersistedRecoveryRecord;
      this.isLocked = true; // General mutations blocked until reconciled
      this.fatalBlock = false; // Valid pending operation, can enter recovery lane
      this.fatalReason = null;
      this.isInitialized = true;
      this.notify();
      return this.getLockState();
    } catch (readErr: any) {
      // Case B: Keystore read failure (transient hardware / OS IPC timeout)
      // Must FAIL CLOSED for current session without inventing durable markers
      this.isLocked = true;
      this.fatalBlock = true;
      this.fatalReason = 'KEYSTORE_READ_FAILURE';
      this.persistedRecoveryRecord = null;
      this.isInitialized = true;
      this.notify();
      return this.getLockState();
    }
  }

  /**
   * Quarantine Algorithm:
   * Safely moves corrupted data to a timestamped backup key, verifies the backup read-back,
   * writes a durable tombstone to the primary key, and fails closed.
   */
  private static async quarantineCorruptValue(rawVal: string, reason: string): Promise<boolean> {
    try {
      let backupKey: string | null = null;

      // Candidate search (up to 5 attempts)
      for (let i = 0; i < 5; i++) {
        const candidate = `${FINFLOW_QUARANTINE_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        try {
          const existing = await this.store.getItemAsync(candidate);
          if (existing === null) {
            backupKey = candidate;
            break;
          }
        } catch {
          // If reading candidate throws, absence NOT proven -> reject candidate
          continue;
        }
      }

      if (!backupKey) {
        // Could not safely establish candidate absence -> preserve primary, fail closed
        return false;
      }

      // Write corrupted data to backup key
      await this.store.setItemAsync(backupKey, rawVal);

      // Verify backup read-back
      const readBack = await this.store.getItemAsync(backupKey);
      if (readBack !== rawVal) {
        return false;
      }

      // Write durable fatal tombstone to primary key
      const tombstone: QuarantinedTombstone = {
        status: 'QUARANTINED',
        schemaVersion: 1,
        backupKey,
        quarantinedAt: Date.now(),
        reason
      };
      const tombstoneJson = JSON.stringify(tombstone);
      await this.store.setItemAsync(FINFLOW_RECOVERY_KEY, tombstoneJson);

      // Verify tombstone read-back
      const verifiedTombstone = await this.store.getItemAsync(FINFLOW_RECOVERY_KEY);
      return verifiedTombstone === tombstoneJson;
    } catch {
      // Any quarantine step failure aborts and preserves original primary record
      return false;
    }
  }

  /**
   * Guarded Mutation Dispatch:
   * Single enforcement gateway for all financial mutations.
   * Acquires synchronous Turn-0 lock, persists record to SecureStore before dispatch,
   * dispatches the API operation, and retires or retains based on source-verified identity.
   */
  static async executeGuardedMutation<T>(config: GuardedMutationConfig<T>): Promise<T> {
    // 1. SYNCHRONOUS TURN-0 LOCK ACQUISITION
    if (this.isLocked || this.persistedRecoveryRecord !== null || this.fatalBlock) {
      throw new FinancialLockError('FINANCIAL_MUTATION_LOCKED: A financial mutation is already in-flight or recovery is pending.');
    }

    // 2. OFFLINE PRE-FLIGHT CHECK
    if (NetworkConnectivity.isOffline()) {
      throw new NetworkOfflineError();
    }

    this.isLocked = true;
    this.notify();

    // 3. Build and Validate Persisted Recovery Record
    const sanitizedPayload = { ...config.payload };
    delete (sanitizedPayload as any).pin;

    const record: PersistedRecoveryRecord = {
      schemaVersion: 1,
      operationId: generateUuid(),
      type: config.type,
      idempotencyKey: config.idempotencyKey.trim(),
      payload: sanitizedPayload,
      dispatchedAt: Date.now()
    };

    const validation = validateRecordStructure(record);
    if (!validation.valid) {
      this.isLocked = false;
      this.notify();
      throw new FinancialRecoveryError(`INVALID_MUTATION_PAYLOAD: ${validation.reason}`, 'INVALID_MUTATION_PAYLOAD');
    }

    const recordJson = JSON.stringify(record);

    // 3. Durable Persistence Before Network Dispatch
    try {
      await this.store.setItemAsync(FINFLOW_RECOVERY_KEY, recordJson);

      // Verify write
      const verified = await this.store.getItemAsync(FINFLOW_RECOVERY_KEY);
      if (verified !== recordJson) {
        throw new Error('Read-back verification mismatch');
      }
    } catch (persistErr) {
      // FAIL CLOSED: Final persistence state cannot be proven. Keep lock active!
      this.persistedRecoveryRecord = record;
      this.notify();
      throw new FinancialLockError('PERSISTENCE_FAILURE: Could not verify durable recovery record. Failing closed.');
    }

    this.persistedRecoveryRecord = record;
    this.notify();

    // 4. Execute Network Dispatch
    try {
      const response: any = await config.dispatch();

      // 5. Operation-Specific Identity Verification
      if (config.type === 'TRANSFER') {
        const t = response?.transfer || response;
        const idMatches = !!(t?.id || t?.transfer_id);
        const amountMatches = String(t?.amountCents || t?.amount_cents) === String(record.payload.amountCents);
        const currMatches = (t?.currency || t?.sourceCurrency) === record.payload.currency;
        const benMatches = (t?.beneficiaryId || t?.beneficiary_id) === record.payload.beneficiaryId;

        if (idMatches && amountMatches && currMatches && benMatches) {
          await this.retireRecord();
          return response;
        } else {
          // Identity mismatch: Retain record and keep locked!
          throw new FinancialRecoveryError('RESPONSE_IDENTITY_MISMATCH: Transfer identity does not match stored record.', 'RESPONSE_IDENTITY_MISMATCH');
        }
      } else if (config.type === 'EXCHANGE') {
        const quoteIdMatches = response?.quoteId === record.payload.quoteId;
        if (quoteIdMatches) {
          await this.retireRecord();
          return response;
        } else {
          // Quote ID mismatch: Retain record and keep locked!
          throw new FinancialRecoveryError('RESPONSE_IDENTITY_MISMATCH: Exchange quoteId does not match stored record.', 'RESPONSE_IDENTITY_MISMATCH');
        }
      } else if (config.type === 'DEPOSIT') {
        // Critical Restriction (Non-Negotiable Rule 5):
        // Fresh vs cached responses have inconsistent shapes and lack standardized identity contract.
        // Client cannot authoritatively prove deposit identity purely from response DTO.
        // Record is retained and financial lock is kept active!
        this.isLocked = true;
        this.notify();
        return response;
      }

      return response;
    } catch (dispatchErr: any) {
      // If already a domain error, rethrow directly
      if (dispatchErr instanceof FinancialRecoveryError || dispatchErr instanceof FinancialLockError) {
        this.isLocked = true;
        this.notify();
        throw dispatchErr;
      }

      // 6. Error Classification
      const normalized = normalizeApiError(dispatchErr);
      const statusCode = dispatchErr?.response?.status || dispatchErr?.statusCode || normalized.statusCode;
      const errorCode = dispatchErr?.response?.data?.errorCode || dispatchErr?.response?.data?.code || dispatchErr?.code || normalized.code;

      // Stable pre-transaction terminal errors (proven rolled back or never committed)
      const isValidationError = statusCode === 400 && errorCode === 'VALIDATION_ERROR';
      const isInsufficientFunds = statusCode === 422 && errorCode === 'INSUFFICIENT_FUNDS';
      const isKycLimitExceeded = statusCode === 422 && errorCode === 'KYC_LIMIT_EXCEEDED';

      if (isValidationError || isInsufficientFunds || isKycLimitExceeded) {
        await this.retireRecord();
        throw normalized;
      }

      // Ambiguous outcomes (401, 409, 5xx, timeout, transport failures):
      // Must RETAIN recovery record and KEEP locked!
      this.isLocked = true;
      this.notify();
      throw normalized;
    }
  }

  /**
   * Single-Flight Recovery Retry:
   * Uses only internally persisted record. Synchronously acquires recoveryInProgress guard.
   */
  static async executeRecoveryRetry(
    rawDispatchFn: (record: PersistedRecoveryRecord, authPin?: string) => Promise<any>,
    authPin?: string
  ): Promise<RecoveryResult> {
    // 1. SYNCHRONOUS TURN-0 GUARD
    if (this.recoveryInProgress) {
      throw new FinancialLockError('RECOVERY_IN_PROGRESS: A recovery retry attempt is already in flight.');
    }
    if (!this.persistedRecoveryRecord) {
      throw new FinancialLockError('NO_PENDING_RECOVERY: No pending recovery record exists.');
    }
    if (this.fatalBlock) {
      throw new FinancialLockError('FATAL_BLOCK: Device is in a fatal security state.');
    }

    // Check offline status before attempting network retry
    if (NetworkConnectivity.isOffline()) {
      return {
        success: false,
        retired: false,
        retained: true,
        reason: 'OFFLINE_RECOVERY_PAUSED',
        error: new NetworkOfflineError('NETWORK_OFFLINE: Device is offline. Recovery retry paused.')
      };
    }

    this.recoveryInProgress = true;
    this.notify();

    const record = this.persistedRecoveryRecord;

    try {
      const response = await rawDispatchFn(record, authPin);

      // Evaluate response identity
      if (record.type === 'TRANSFER') {
        const t = response?.transfer || response;
        const idMatches = !!(t?.id || t?.transfer_id);
        const amountMatches = String(t?.amountCents || t?.amount_cents) === String(record.payload.amountCents);
        const currMatches = (t?.currency || t?.sourceCurrency) === record.payload.currency;
        const benMatches = (t?.beneficiaryId || t?.beneficiary_id) === record.payload.beneficiaryId;

        if (idMatches && amountMatches && currMatches && benMatches) {
          await this.retireRecord();
          return { success: true, retired: true, retained: false, data: response };
        } else {
          return { success: false, retired: false, retained: true, reason: 'IDENTITY_MISMATCH' };
        }
      } else if (record.type === 'EXCHANGE') {
        if (response?.quoteId === record.payload.quoteId) {
          await this.retireRecord();
          return { success: true, retired: true, retained: false, data: response };
        } else {
          return { success: false, retired: false, retained: true, reason: 'QUOTE_ID_MISMATCH' };
        }
      } else if (record.type === 'DEPOSIT') {
        // Critical Restriction (Non-Negotiable Rule 5):
        // Response cannot be verified using an existing documented contract -> retain record
        return { success: false, retired: false, retained: true, reason: 'DEPOSIT_IDENTITY_UNVERIFIED_CONTRACT_LIMITATION', data: response };
      }

      return { success: true, retired: false, retained: true, data: response };
    } catch (err: any) {
      const normalized = normalizeApiError(err);
      const statusCode = err?.response?.status || err?.statusCode || normalized.statusCode;
      const errorCode = err?.response?.data?.errorCode || err?.response?.data?.code || err?.code || normalized.code;

      // Stable pre-transaction terminal errors:
      const isValidationError = statusCode === 400 && errorCode === 'VALIDATION_ERROR';
      const isInsufficientFunds = statusCode === 422 && errorCode === 'INSUFFICIENT_FUNDS';
      const isKycLimitExceeded = statusCode === 422 && errorCode === 'KYC_LIMIT_EXCEEDED';

      if (isValidationError || isInsufficientFunds || isKycLimitExceeded) {
        await this.retireRecord();
        return { success: false, retired: true, retained: false, error: normalized };
      }

      // Ambiguous / Auth / 401 / 409 / 5xx / Network -> RETAIN
      return { success: false, retired: false, retained: true, error: normalized };
    } finally {
      // Synchronous recovery lock released; global financial lock remains TRUE until record is retired
      this.recoveryInProgress = false;
      this.notify();
    }
  }

  /**
   * Authoritatively retires the persisted recovery record and unlocks financial mutations.
   * Used when an operation is confirmed or reconciled.
   */
  static async resolveAndRetireRecord(): Promise<void> {
    await this.retireRecord();
  }

  /**
   * Safely deletes the primary record and verifies deletion before releasing global lock.
   */
  private static async retireRecord(): Promise<void> {
    try {
      await this.store.deleteItemAsync(FINFLOW_RECOVERY_KEY);
      const check = await this.store.getItemAsync(FINFLOW_RECOVERY_KEY);
      if (check !== null) {
        throw new Error('Key remains present after delete');
      }
    } catch (delErr: any) {
      // Failed to delete -> FAIL CLOSED!
      this.isLocked = true;
      this.notify();
      throw new FinancialLockError(`FAILED_TO_RETIRE_RECORD: Keystore deletion failed (${delErr.message}). Keeping lock active.`);
    }

    this.persistedRecoveryRecord = null;
    this.isLocked = false;
    this.notify();
  }
}
