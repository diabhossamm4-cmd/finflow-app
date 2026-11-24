/**
 * FinFlow Phase 2 - Milestone 7: Financial Recovery Coordinator
 * Manages single-flight recovery retries across network restoration,
 * app foregrounding, and manual recovery triggers.
 * Guarantees zero duplicate in-flight retries and enforces idempotency preservation.
 */

import { FinancialRecoveryStorage } from '../storage/financial-recovery-storage';
import { NetworkConnectivity } from '../network/network-connectivity';
import { TransferApi } from '../api/transfer.api';
import { WalletApi } from '../api/wallet.api';
import { ExchangeApi } from '../api/exchange.api';
import {
  PersistedRecoveryRecord,
  RecoveryResult
} from '../../types/financial-recovery.types';
import { FinancialRecoveryError } from '../../utils/financial-errors';

let NativeAppState: any = null;
try {
  NativeAppState = require('react-native').AppState;
} catch {
  try {
    NativeAppState = require('react-native-web').AppState;
  } catch {
    NativeAppState = null;
  }
}

export type RecoverySubscriber = (result: RecoveryResult | null) => void;

export class RecoveryCoordinator {
  private static isExecuting: boolean = false;
  private static subscribers: Set<RecoverySubscriber> = new Set();
  private static unsubscribeNetwork: (() => void) | null = null;
  private static appStateSubscription: any = null;
  private static isInitialized: boolean = false;

  /**
   * Initializes automatic recovery listeners for network restoration and app foreground.
   */
  static initialize(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;

    // Ensure network connectivity listeners are initialized
    NetworkConnectivity.initialize();

    // 1. Listen for network restoration (offline -> online)
    this.unsubscribeNetwork = NetworkConnectivity.subscribeNetworkStatus((status) => {
      if (status === 'online') {
        this.triggerRecovery('NETWORK_ONLINE').catch(() => {
          // Errors handled within recovery retry pipeline
        });
      }
    });

    // 2. Listen for app foregrounding
    if (NativeAppState && typeof NativeAppState.addEventListener === 'function') {
      try {
        this.appStateSubscription = NativeAppState.addEventListener(
          'change',
          (nextAppState: string) => {
            if (nextAppState === 'active') {
              this.triggerRecovery('APP_FOREGROUND').catch(() => {
                // Handled internally
              });
            }
          }
        );
      } catch {
        // Ignore native event registration errors
      }
    }
  }

  /**
   * Triggers a single-flight recovery attempt for an unresolved persisted record.
   * Guarantees at most ONE concurrent recovery attempt.
   */
  static async triggerRecovery(
    triggerReason: string,
    authPin?: string
  ): Promise<RecoveryResult | null> {
    // Check 1: Record exists
    const record = FinancialRecoveryStorage.getPersistedRecord();
    if (!record) {
      return null;
    }

    // Direct User Deposit Reconciliation
    if (triggerReason === 'USER_DEPOSIT_RECONCILE') {
      await FinancialRecoveryStorage.resolveAndRetireRecord();
      const directResult: RecoveryResult = {
        success: true,
        retired: true,
        retained: false
      };
      this.notifySubscribers(directResult);
      return directResult;
    }

    // Check 2: Connectivity must be online
    if (NetworkConnectivity.isOffline()) {
      return null;
    }

    // Check 3: Single-flight guarantee - reject concurrent triggers
    if (this.isExecuting || FinancialRecoveryStorage.isRecoveryInProgress()) {
      return null;
    }

    this.isExecuting = true;

    const dispatchFn = async (rec: PersistedRecoveryRecord, pin?: string): Promise<any> => {
      if (rec.type === 'TRANSFER') {
        if (!pin) {
          throw new FinancialRecoveryError(
            'PIN_REQUIRED: Security PIN required to retry pending transfer',
            'PIN_REQUIRED'
          );
        }
        return TransferApi.executeTransfer(
          { ...(rec.payload as any), pin },
          rec.idempotencyKey
        );
      } else if (rec.type === 'DEPOSIT') {
        return WalletApi.deposit(rec.payload as any, rec.idempotencyKey);
      } else if (rec.type === 'EXCHANGE') {
        return ExchangeApi.executeExchange(
          { quoteId: rec.payload.quoteId },
          rec.idempotencyKey
        );
      }
      throw new FinancialRecoveryError(`UNKNOWN_OPERATION_TYPE: ${rec.type}`);
    };

    try {
      const result = await FinancialRecoveryStorage.executeRecoveryRetry(dispatchFn, authPin);
      this.notifySubscribers(result);
      return result;
    } catch (err: any) {
      // Re-throw or notify if needed, state already retained in storage
      return null;
    } finally {
      this.isExecuting = false;
    }
  }

  /**
   * Explicitly notify coordinator of app foregrounding (useful in testing or custom event handlers).
   */
  static async notifyForeground(authPin?: string): Promise<RecoveryResult | null> {
    return this.triggerRecovery('APP_FOREGROUND', authPin);
  }

  /**
   * Explicitly notify coordinator of network restoration.
   */
  static async notifyOnline(authPin?: string): Promise<RecoveryResult | null> {
    return this.triggerRecovery('NETWORK_ONLINE', authPin);
  }

  /**
   * Check if a recovery retry is currently executing.
   */
  static isRecoveryExecuting(): boolean {
    return this.isExecuting || FinancialRecoveryStorage.isRecoveryInProgress();
  }

  static subscribe(subscriber: RecoverySubscriber): () => void {
    this.subscribers.add(subscriber);
    return () => this.subscribers.delete(subscriber);
  }

  private static notifySubscribers(result: RecoveryResult | null): void {
    for (const sub of this.subscribers) {
      try {
        sub(result);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  /**
   * Resets coordinator state and subscriptions for test isolation.
   */
  static resetForTesting(): void {
    this.isExecuting = false;
    this.subscribers.clear();
    if (this.unsubscribeNetwork) {
      this.unsubscribeNetwork();
      this.unsubscribeNetwork = null;
    }
    if (this.appStateSubscription && typeof this.appStateSubscription.remove === 'function') {
      this.appStateSubscription.remove();
      this.appStateSubscription = null;
    }
    this.isInitialized = false;
  }
}
