/**
 * FinFlow Phase 2 - Milestone 7: Financial Recovery Domain Types
 * Strict typed contracts for durable idempotency recovery, lock state, and quarantine safety.
 */

export type FinancialOperationType = 'TRANSFER' | 'DEPOSIT' | 'EXCHANGE';

export interface TransferPayload {
  beneficiaryId: string;
  currency: string;
  amountCents: string;
  reference?: string | null;
}

export interface DepositPayload {
  currency: string;
  amountCents: string;
}

export interface ExchangePayload {
  quoteId: string;
}

export type FinancialPayload = TransferPayload | DepositPayload | ExchangePayload;

/**
 * Authoritative persisted recovery record schema (v1).
 * PIN is NEVER persisted.
 */
export interface PersistedRecoveryRecord {
  schemaVersion: 1;
  operationId: string;
  type: FinancialOperationType;
  idempotencyKey: string;
  payload: Record<string, any>;
  dispatchedAt: number;
}

export interface QuarantinedTombstone {
  status: 'QUARANTINED';
  schemaVersion: 1;
  backupKey: string;
  quarantinedAt: number;
  reason: string;
}

export interface RecoveryInitState {
  isInitialized: boolean;
  fatalBlock: boolean;
  fatalReason?: string | null;
  isLocked: boolean;
  pendingRecord: PersistedRecoveryRecord | null;
}

export interface GuardedMutationConfig<T> {
  type: FinancialOperationType;
  idempotencyKey: string;
  payload: Record<string, any>;
  dispatch: () => Promise<T>;
}

export interface RecoveryResult {
  success: boolean;
  retired: boolean;
  retained: boolean;
  reason?: string;
  data?: any;
  error?: any;
}

export interface SecureStoreAdapter {
  getItemAsync(key: string, options?: any): Promise<string | null>;
  setItemAsync(key: string, value: string, options?: any): Promise<void>;
  deleteItemAsync(key: string, options?: any): Promise<void>;
}
