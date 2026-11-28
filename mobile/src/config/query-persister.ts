import AsyncStorage from '@react-native-async-storage/async-storage';
import { PersistedClient, Persister } from '@tanstack/react-query-persist-client';

export const CURRENT_STORAGE_KEY = 'FINFLOW_QUERY_OFFLINE_CACHE_V2';
export const LEGACY_STORAGE_KEYS = ['FINFLOW_QUERY_OFFLINE_CACHE_V1'];
export const CACHE_BUSTER_VERSION = 'finflow-v2.0.0';

// In-memory fallback for headless tests or environments lacking native storage
export const memoryStore = new Map<string, string>();

export async function getStoredItem(key: string): Promise<string | null> {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      // Ignore web storage quota errors
    }
  }
  try {
    if (AsyncStorage && typeof AsyncStorage.getItem === 'function') {
      return await AsyncStorage.getItem(key);
    }
  } catch {
    // Fallback to memory
  }
  return memoryStore.get(key) || null;
}

export async function setStoredItem(key: string, value: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(key, value);
      return;
    } catch {
      // Ignore web storage quota errors
    }
  }
  try {
    if (AsyncStorage && typeof AsyncStorage.setItem === 'function') {
      await AsyncStorage.setItem(key, value);
      return;
    }
  } catch {
    // Fallback to memory
  }
  memoryStore.set(key, value);
}

export async function removeStoredItem(key: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(key);
      return;
    } catch {
      // Ignore
    }
  }
  try {
    if (AsyncStorage && typeof AsyncStorage.getItem === 'function') {
      await AsyncStorage.removeItem(key);
      return;
    }
  } catch {
    // Ignore
  }
  memoryStore.delete(key);
}

export const SENSITIVE_QUERY_ROOTS = new Set([
  'wallet',
  'transfers',
  'transactions',
  'kyc',
  'notifications',
  'beneficiaries',
  'user'
]);

/**
 * Universal React Query Persister for FinFlow Mobile.
 * Works seamlessly across iOS, Android (via AsyncStorage), Web (localStorage),
 * and Node.js testing harnesses.
 */
export const asyncStoragePersister: Persister = {
  persistClient: async (client: PersistedClient) => {
    try {
      // Purge legacy caches whenever saving
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        await removeStoredItem(legacyKey);
      }
      await setStoredItem(CURRENT_STORAGE_KEY, JSON.stringify(client));
    } catch (err) {
      if (__DEV__) {
        console.warn('⚠️ [QueryPersister] Failed to save query cache to storage', err);
      }
    }
  },
  restoreClient: async (): Promise<PersistedClient | undefined> => {
    try {
      // 1. Stale Legacy Cache Rejection & Purge:
      // Always purge all known legacy cache keys on update to prevent cross-version leakage
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        await removeStoredItem(legacyKey);
      }

      // 2. Fetch current version cache
      const data = await getStoredItem(CURRENT_STORAGE_KEY);
      if (!data) return undefined;

      let parsed: PersistedClient;
      try {
        parsed = JSON.parse(data);
      } catch {
        await removeStoredItem(CURRENT_STORAGE_KEY);
        return undefined;
      }

      // 3. Version Buster Check: Reject outdated versions immediately
      if (parsed.buster && parsed.buster !== CACHE_BUSTER_VERSION) {
        if (__DEV__) {
          console.warn(`⚠️ [QueryPersister] Outdated cache version (${parsed.buster} vs ${CACHE_BUSTER_VERSION}). Purging stale cache.`);
        }
        await removeStoredItem(CURRENT_STORAGE_KEY);
        return undefined;
      }

      // 4. Restore Sanitization Defense:
      // Even if private queries somehow existed in stored state, strictly sanitize them out on restore!
      if (parsed.clientState && Array.isArray(parsed.clientState.queries)) {
        parsed.clientState.queries = parsed.clientState.queries.filter((q: any) => {
          const rootKey = Array.isArray(q.queryKey) ? q.queryKey[0] : q.queryKey;
          if (typeof rootKey === 'string' && SENSITIVE_QUERY_ROOTS.has(rootKey)) {
            return false;
          }
          return true;
        });
      }

      return parsed;
    } catch (err) {
      if (__DEV__) {
        console.warn('⚠️ [QueryPersister] Failed to restore query cache from storage', err);
      }
      return undefined;
    }
  },
  removeClient: async () => {
    try {
      await removeStoredItem(CURRENT_STORAGE_KEY);
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        await removeStoredItem(legacyKey);
      }
    } catch (err) {
      if (__DEV__) {
        console.warn('⚠️ [QueryPersister] Failed to remove query cache', err);
      }
    }
  }
};
