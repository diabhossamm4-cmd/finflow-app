import React, { useState, useEffect, useContext } from 'react';
import { View, Text, TouchableOpacity, Modal, ActivityIndicator } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { PersistedRecoveryRecord } from '../../types/financial-recovery.types';
import { RecoveryCoordinator } from '../../services/recovery/recovery-coordinator';
import { NetworkConnectivity } from '../../services/network/network-connectivity';
import { PinPad } from './PinPad';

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

interface RecoveryBannerProps {
  testID?: string;
  record: PersistedRecoveryRecord;
}

/**
 * RecoveryBanner Component:
 * Displays persistent financial reconciliation status when an ambiguous mutation
 * has been retained in durable SecureStore.
 *
 * For TRANSFER records, provides an interactive PIN verification entry point
 * connected strictly to RecoveryCoordinator. The PIN is transient in memory and
 * is NEVER persisted or logged.
 */
export const RecoveryBanner: React.FC<RecoveryBannerProps> = ({
  testID = 'recovery-banner',
  record
}) => {
  const [isPinModalVisible, setIsPinModalVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinKey, setPinKey] = useState(0);

  let insets: any = null;
  if (SafeAreaInsetsContext) {
    try {
      insets = useContext(SafeAreaInsetsContext);
    } catch {
      insets = null;
    }
  }
  const topInset = insets?.top ?? 0;

  const handleReconcileDeposit = async () => {
    if (isSubmitting || RecoveryCoordinator.isRecoveryExecuting()) {
      return;
    }
    setIsSubmitting(true);
    try {
      await RecoveryCoordinator.triggerRecovery('USER_DEPOSIT_RECONCILE');
    } catch {
      // Ignored: failure retains state
    } finally {
      setIsSubmitting(false);
    }
  };

  // App Backgrounding: Clear transient PIN UI state and dismiss modal if backgrounded
  useEffect(() => {
    if (!NativeAppState || typeof NativeAppState.addEventListener !== 'function') {
      return;
    }
    try {
      const subscription = NativeAppState.addEventListener(
        'change',
        (nextAppState: string) => {
          if (nextAppState === 'background' || nextAppState === 'inactive') {
            setIsPinModalVisible(false);
            setPinError(null);
            setPinKey((k) => k + 1);
          }
        }
      );
      return () => {
        if (subscription && typeof subscription.remove === 'function') {
          subscription.remove();
        }
      };
    } catch {
      // Ignore native event listener registration errors in unsupported runtimes
    }
  }, []);

  const handleOpenPinModal = () => {
    setPinError(null);
    setPinKey((k) => k + 1);
    setIsPinModalVisible(true);
  };

  const handleClosePinModal = () => {
    if (isSubmitting) return; // Disallow closing while network dispatch is active
    setIsPinModalVisible(false);
    setPinError(null);
    setPinKey((k) => k + 1); // Discards transient pin state in PinPad
  };

  const handlePinComplete = async (enteredPin: string) => {
    // 1. Single-Flight Concurrency Guard
    if (isSubmitting || RecoveryCoordinator.isRecoveryExecuting()) {
      return;
    }

    // 2. Offline Pre-Flight Check
    if (NetworkConnectivity.isOffline()) {
      setPinError('Device is offline. Please reconnect to verify transfer.');
      setPinKey((k) => k + 1);
      return;
    }

    // 3. Format Validation (4 numeric digits)
    if (!enteredPin || enteredPin.length !== 4 || !/^\d{4}$/.test(enteredPin)) {
      setPinError('Security PIN must be exactly 4 numeric digits.');
      return;
    }

    setIsSubmitting(true);
    setPinError(null);

    try {
      // 4. Strict Routing: UI -> RecoveryCoordinator -> FinancialRecoveryStorage
      const result = await RecoveryCoordinator.triggerRecovery(
        'USER_PIN_RETRY',
        enteredPin
      );

      if (result && result.success && result.retired) {
        // Authoritative success: record retired, close modal
        setIsPinModalVisible(false);
        setPinError(null);
      } else {
        const err = result?.error;
        const isAuthError =
          err?.statusCode === 401 ||
          err?.code === 'UNAUTHORIZED' ||
          String(err?.message || '').toLowerCase().includes('pin');

        if (isAuthError) {
          setPinError('Invalid security PIN. Please try again.');
        } else {
          setPinError(
            err?.message ||
              'Transfer reconciliation failed. Recovery record retained.'
          );
        }
        // Force remount of PinPad to clear transient digits
        setPinKey((k) => k + 1);
      }
    } catch (e: any) {
      setPinError(e?.message || 'Unexpected error during transfer recovery.');
      setPinKey((k) => k + 1);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <View
        testID={testID}
        style={{ paddingTop: Math.max(topInset, 12) }}
        className="bg-amber-50 dark:bg-amber-950 border-b border-amber-500/30 px-4 pb-3"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-1 pr-2">
            <Text className="text-sm font-bold text-amber-900 dark:text-amber-100">
              Pending {record.type} Reconciliation
            </Text>
            <Text className="text-sm text-amber-900 dark:text-amber-100 mt-0.5">
              A previous {record.type.toLowerCase()} is unconfirmed. New transactions are paused.
            </Text>
          </View>
          <View className="rounded-xl bg-amber-400/40 px-2.5 py-2">
            <Text className="font-mono text-xs font-semibold text-amber-950 dark:text-amber-50">
              Key: {record.idempotencyKey.slice(0, 8)}...
            </Text>
          </View>
        </View>

        {/* Deposit-specific interactive reconciliation action */}
        {record.type === 'DEPOSIT' && (
          <View className="mt-2.5 flex-row items-center justify-between pt-2 border-t border-amber-500/20">
            <Text className="text-xs text-amber-900 dark:text-amber-100 flex-1 pr-2">
              Deposit recorded on ledger. Tap to confirm and unlock account.
            </Text>
            <TouchableOpacity
              testID="recovery-reconcile-deposit-btn"
              accessibilityRole="button"
              accessibilityLabel="Reconcile and unlock deposit"
              onPress={handleReconcileDeposit}
              disabled={isSubmitting}
              className="bg-amber-500/30 active:bg-amber-500/50 px-3 py-1.5 rounded-lg border border-amber-400/40"
            >
              <Text className="text-xs font-bold text-amber-950 dark:text-amber-50">
                {isSubmitting ? 'Unlocking...' : 'Confirm & Unlock'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Transfer-specific interactive recovery action */}
        {record.type === 'TRANSFER' && (
          <View className="mt-2.5 flex-row items-center justify-between pt-2 border-t border-amber-500/20">
            <Text className="text-xs text-amber-900 dark:text-amber-100 flex-1 pr-2">
              Enter security PIN to safely verify and reconcile this transfer.
            </Text>
            <TouchableOpacity
              testID="recovery-enter-pin-btn"
              accessibilityRole="button"
              accessibilityLabel="Enter PIN to reconcile transfer"
              onPress={handleOpenPinModal}
              className="bg-amber-500/30 active:bg-amber-500/50 px-3 py-1.5 rounded-lg border border-amber-400/40"
            >
              <Text className="text-xs font-bold text-amber-950 dark:text-amber-50">
                Enter PIN
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Interactive PIN Recovery Modal */}
      {record.type === 'TRANSFER' && (
        <Modal
          testID="recovery-pin-modal"
          visible={isPinModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={handleClosePinModal}
        >
          <View className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4">
            <View className="w-full sm:max-w-md bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl p-6 pb-10 items-center shadow-2xl">
              {isSubmitting ? (
                <View className="items-center py-10">
                  <ActivityIndicator
                    size="large"
                    color="#F59E0B"
                    className="mb-4"
                  />
                  <Text className="text-white text-lg font-bold mb-1">
                    Reconciling Transfer...
                  </Text>
                  <Text className="text-slate-400 text-xs text-center font-medium">
                    Verifying idempotency key and ledger status with backend.
                  </Text>
                </View>
              ) : (
                <PinPad
                  key={pinKey}
                  title="Authorize Recovery"
                  subtitle="Enter your 4-digit security PIN to safely retry reconciliation"
                  onComplete={handlePinComplete}
                  onCancel={handleClosePinModal}
                  error={pinError || undefined}
                />
              )}
            </View>
          </View>
        </Modal>
      )}
    </>
  );
};
