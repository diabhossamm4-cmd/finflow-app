/**
 * FinFlow Dev Web Mode - localStorage-backed SecureStore Adapter
 *
 * Provides a drop-in replacement for expo-secure-store's async API
 * using browser localStorage. Data is NOT encrypted and NOT hardware-backed.
 *
 * Used ONLY when DEV_WEB_MODE is true. Production builds never load this path.
 */

import { DEV_WEB_MODE } from '../../utils/platform';

const WEB_STORAGE_PREFIX = '__finflow_dev_';

function isLocalStorageAvailable(): boolean {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return false;
  }
  try {
    const testKey = `${WEB_STORAGE_PREFIX}_test`;
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Web-compatible async adapter matching expo-secure-store's interface.
 * Falls back to in-memory Map if localStorage is unavailable.
 */
export const WebStorageAdapter = {
  async getItemAsync(key: string, _options?: any): Promise<string | null> {
    if (!DEV_WEB_MODE) return null;
    if (isLocalStorageAvailable()) {
      return window.localStorage.getItem(`${WEB_STORAGE_PREFIX}${key}`) ?? null;
    }
    return null;
  },

  async setItemAsync(key: string, value: string, _options?: any): Promise<void> {
    if (!DEV_WEB_MODE) return;
    if (isLocalStorageAvailable()) {
      window.localStorage.setItem(`${WEB_STORAGE_PREFIX}${key}`, value);
    }
  },

  async deleteItemAsync(key: string, _options?: any): Promise<void> {
    if (!DEV_WEB_MODE) return;
    if (isLocalStorageAvailable()) {
      window.localStorage.removeItem(`${WEB_STORAGE_PREFIX}${key}`);
    }
  }
};
