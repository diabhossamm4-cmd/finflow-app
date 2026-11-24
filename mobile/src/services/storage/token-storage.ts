// In-memory fallback for testing environments and fallback storage
const memoryStore = new Map<string, string>();

const ACCESS_TOKEN_KEY = 'finflow_access_token';
const REFRESH_TOKEN_KEY = 'finflow_refresh_token';

import { DEV_WEB_MODE } from '../../utils/platform';
import { WebStorageAdapter } from './web-storage-adapter';

let SecureStore: any = null;
try {
  // Dynamic load to support both native Expo runtime and Node.js testing
  SecureStore = require('expo-secure-store');
} catch {
  SecureStore = null;
}

function isSecureStoreAvailable(): boolean {
  return SecureStore !== null && typeof SecureStore.getItemAsync === 'function';
}

/**
 * Resolves the active storage backend:
 * 1. DEV_WEB_MODE → WebStorageAdapter (localStorage)
 * 2. Native → expo-secure-store
 * 3. Fallback → in-memory Map
 */
function getStorageBackend(): 'web' | 'native' | 'memory' {
  if (DEV_WEB_MODE) return 'web';
  if (isSecureStoreAvailable()) return 'native';
  return 'memory';
}

/**
 * TokenStorage Service:
 * Wraps platform hardware keystores (iOS Keychain / Android Keystore).
 * Note: Storage writes are managed and serialized by the API client's refresh mutex
 * to guarantee that concurrent refresh requests never race or write stale tokens.
 */
export const TokenStorage = {
  async getAccessToken(): Promise<string | null> {
    const backend = getStorageBackend();
    if (backend === 'web') {
      return WebStorageAdapter.getItemAsync(ACCESS_TOKEN_KEY);
    }
    if (backend !== 'native') {
      return memoryStore.get(ACCESS_TOKEN_KEY) || null;
    }
    try {
      return await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    } catch {
      return memoryStore.get(ACCESS_TOKEN_KEY) || null;
    }
  },

  async setAccessToken(token: string): Promise<void> {
    const backend = getStorageBackend();
    if (backend === 'web') {
      await WebStorageAdapter.setItemAsync(ACCESS_TOKEN_KEY, token);
      return;
    }
    memoryStore.set(ACCESS_TOKEN_KEY, token);
    if (backend === 'native') {
      try {
        await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token, {
          keychainAccessible: SecureStore.WHEN_UNLOCKED
        });
      } catch {
        // Fallback recorded in memoryStore
      }
    }
  },

  async getRefreshToken(): Promise<string | null> {
    const backend = getStorageBackend();
    if (backend === 'web') {
      return WebStorageAdapter.getItemAsync(REFRESH_TOKEN_KEY);
    }
    if (backend !== 'native') {
      return memoryStore.get(REFRESH_TOKEN_KEY) || null;
    }
    try {
      return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      return memoryStore.get(REFRESH_TOKEN_KEY) || null;
    }
  },

  async setRefreshToken(token: string): Promise<void> {
    const backend = getStorageBackend();
    if (backend === 'web') {
      await WebStorageAdapter.setItemAsync(REFRESH_TOKEN_KEY, token);
      return;
    }
    memoryStore.set(REFRESH_TOKEN_KEY, token);
    if (backend === 'native') {
      try {
        await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
        });
      } catch {
        // Fallback recorded in memoryStore
      }
    }
  },

  async setTokens(tokens: { accessToken: string; refreshToken: string }): Promise<void> {
    await this.setAccessToken(tokens.accessToken);
    await this.setRefreshToken(tokens.refreshToken);
  },

  async clearTokens(): Promise<void> {
    const backend = getStorageBackend();
    if (backend === 'web') {
      await WebStorageAdapter.deleteItemAsync(ACCESS_TOKEN_KEY);
      await WebStorageAdapter.deleteItemAsync(REFRESH_TOKEN_KEY);
      return;
    }
    memoryStore.delete(ACCESS_TOKEN_KEY);
    memoryStore.delete(REFRESH_TOKEN_KEY);
    if (backend === 'native') {
      try {
        await Promise.all([
          SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
          SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
        ]);
      } catch {
        // Cleared in memory
      }
    }
  }
};
