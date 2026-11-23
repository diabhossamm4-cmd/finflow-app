/**
 * FinFlow Phase 2 - Milestone 7: Recovery Initialization Hook
 * Connects Root Layout to the hardware-backed FinancialRecoveryStorage startup gate.
 */

import { useState, useEffect, useCallback } from 'react';
import { FinancialRecoveryStorage } from '../services/storage/financial-recovery-storage';
import { RecoveryCoordinator } from '../services/recovery/recovery-coordinator';
import { RecoveryInitState, PersistedRecoveryRecord } from '../types/financial-recovery.types';

export function useRecoveryInit(): RecoveryInitState & {
  retryInitialization: () => Promise<RecoveryInitState>;
} {
  const [state, setState] = useState<RecoveryInitState>(() =>
    FinancialRecoveryStorage.getLockState()
  );

  const syncState = useCallback(() => {
    setState(FinancialRecoveryStorage.getLockState());
  }, []);

  useEffect(() => {
    // Subscribe to synchronous lock and storage state transitions
    const unsubscribe = FinancialRecoveryStorage.subscribe(syncState);

    // Run startup initialization on mount if not already initialized
    if (!state.isInitialized) {
      FinancialRecoveryStorage.initializeOnAppStartup()
        .then(() => {
          RecoveryCoordinator.initialize();
        })
        .catch(() => {
          // Initialization errors fail closed into fatal state internally
        });
    } else {
      RecoveryCoordinator.initialize();
    }

    return unsubscribe;
  }, [syncState, state.isInitialized]);

  const retryInitialization = useCallback(async () => {
    return await FinancialRecoveryStorage.initializeOnAppStartup();
  }, []);

  return {
    ...state,
    retryInitialization
  };
}
