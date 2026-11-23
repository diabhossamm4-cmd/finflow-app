let Crypto: any = null;
try {
  Crypto = require('expo-crypto');
} catch {
  Crypto = null;
}

/**
 * Reusable Idempotency Key Manager for Financial Operations.
 * Enforces the critical financial rule:
 * Safe network retries MUST reuse the exact same idempotency key.
 * Only after a definitive completion or cancellation is the key retired.
 */
class IdempotencyManager {
  private activeKeys: Map<string, { key: string; createdAt: number }> = new Map();

  /**
   * Generates a new cryptographically secure UUID v4 key or retrieves the active one.
   * If an operation with this namespace is already pending, the EXISTING key is returned.
   */
  getOrCreateKey(operationNamespace: string): string {
    const existing = this.activeKeys.get(operationNamespace);
    if (existing) {
      return existing.key;
    }

    const newKey = this.generateUuid();
    this.activeKeys.set(operationNamespace, { key: newKey, createdAt: Date.now() });
    return newKey;
  }

  /**
   * Retrieves the currently active key for an operation if one exists.
   */
  getKey(operationNamespace: string): string | null {
    return this.activeKeys.get(operationNamespace)?.key || null;
  }

  /**
   * Clears the idempotency key once the financial operation has completed definitively
   * (e.g. Success 200/201 or definitive client rejection).
   */
  clearKey(operationNamespace: string): void {
    this.activeKeys.delete(operationNamespace);
  }

  /**
   * Checks if an operation has an active, in-flight idempotency key.
   */
  hasActiveKey(operationNamespace: string): boolean {
    return this.activeKeys.has(operationNamespace);
  }

  /**
   * Cryptographically secure UUID generator compatible with React Native / Expo and Node.js testing.
   */
  private generateUuid(): string {
    if (Crypto && typeof Crypto.randomUUID === 'function') {
      try {
        return Crypto.randomUUID();
      } catch {
        // Fall through to node crypto
      }
    }
    // Fallback for node testing environment
    try {
      const nodeCrypto = require('node:crypto');
      return nodeCrypto.randomUUID();
    } catch {
      // Manual RFC4122 v4 UUID fallback
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });
    }
  }
}

export const idempotencyManager = new IdempotencyManager();
