import AsyncStorage from '@react-native-async-storage/async-storage';
import { PersistedClient, Persister } from '@tanstack/react-query-persist-client';

const STORAGE_KEY = 'FINFLOW_QUERY_OFFLINE_CACHE_V1';

// In-memory fallback for headless tests or environments lacking native storage
const memoryStore = new Map<string, string>();

async function getStoredItem(key: string): Promise<string | null> {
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

async function setStoredItem(key: string, value: string): Promise<void> {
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

async function removeStoredItem(key: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(key);
      return;
    } catch {
      // Ignore
    }
  }
  try {
    if (AsyncStorage && typeof AsyncStorage.removeItem === 'function') {
      await AsyncStorage.removeItem(key);
      return;
    }
  } catch {
    // Ignore
  }
  memoryStore.delete(key);
}

/**
 * Universal React Query Persister for FinFlow Mobile.
 * Works seamlessly across iOS, Android (via AsyncStorage), Web (localStorage),
 * and Node.js testing harnesses.
 */
export const asyncStoragePersister: Persister = {
  persistClient: async (client: PersistedClient) => {
    try {
      await setStoredItem(STORAGE_KEY, JSON.stringify(client));
    } catch (err) {
      if (__DEV__) {
        console.warn('⚠️ [QueryPersister] Failed to save query cache to storage', err);
      }
    }
  },
  restoreClient: async (): Promise<PersistedClient | undefined> => {
    try {
      const data = await getStoredItem(STORAGE_KEY);
      if (!data) return undefined;
      return JSON.parse(data);
    } catch (err) {
      if (__DEV__) {
        console.warn('⚠️ [QueryPersister] Failed to restore query cache from storage', err);
      }
      return undefined;
    }
  },
  removeClient: async () => {
    try {
      await removeStoredItem(STORAGE_KEY);
    } catch (err) {
      if (__DEV__) {
        console.warn('⚠️ [QueryPersister] Failed to remove query cache', err);
      }
    }
  }
};
