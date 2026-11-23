/**
 * FinFlow Phase 2 - Milestone 7: Centralized Network Connectivity Abstraction
 * Provides a single source of truth for device network connectivity,
 * supporting native Android/iOS (expo-network), Web (DOM online/offline events),
 * and testable adapter injection without external library bloat.
 */

import { onlineManager } from '@tanstack/react-query';

export type NetworkStatus = 'online' | 'offline' | 'unknown';

export type NetworkStatusListener = (status: NetworkStatus) => void;

export interface NativeNetworkState {
  isConnected?: boolean;
  isInternetReachable?: boolean;
  type?: string;
}

export interface NativeNetworkProvider {
  getNetworkStateAsync(): Promise<NativeNetworkState>;
  addNetworkStateListener(
    listener: (event: NativeNetworkState) => void
  ): { remove: () => void };
}

export interface NetworkConnectivityAdapter {
  getStatus(): NetworkStatus;
  subscribe(listener: NetworkStatusListener): () => void;
  initialize(): void;
  reset(): void;
}

let NativeExpoNetwork: any = null;
try {
  NativeExpoNetwork = require('expo-network');
} catch {
  NativeExpoNetwork = null;
}

class DefaultNetworkConnectivityAdapter implements NetworkConnectivityAdapter {
  private status: NetworkStatus = 'online';
  private listeners: Set<NetworkStatusListener> = new Set();
  private cleanupSubscription: (() => void) | null = null;
  private isInitialized: boolean = false;
  private customNativeProvider: NativeNetworkProvider | null = null;

  constructor() {
    this.initialize();
  }

  setNativeProviderForTesting(provider: NativeNetworkProvider | null): void {
    if (this.cleanupSubscription) {
      this.cleanupSubscription();
      this.cleanupSubscription = null;
    }
    this.customNativeProvider = provider;
    this.isInitialized = false;
    if (provider) {
      this.initialize();
    }
  }

  initialize(): void {
    if (this.isInitialized) {
      return; // Idempotent: multiple calls do NOT create duplicate listeners
    }
    this.isInitialized = true;
    this.setupListeners();
  }

  private setupListeners(): void {
    // Clean up any stale subscription first
    if (this.cleanupSubscription) {
      this.cleanupSubscription();
      this.cleanupSubscription = null;
    }

    // 1. Injected or Native Expo Network Provider (Android / iOS)
    const nativeProvider = this.customNativeProvider || this.resolveNativeExpoNetwork();
    if (nativeProvider) {
      // Native device: initial status is unknown until probed
      this.status = 'unknown';

      // Asynchronously fetch initial state
      nativeProvider
        .getNetworkStateAsync()
        .then((state) => {
          this.setStatus(this.mapStateToStatus(state));
        })
        .catch(() => {
          // If native query fails, keep fail-safe unknown status
        });

      // Subscribe to physical connectivity transitions
      const sub = nativeProvider.addNetworkStateListener((event) => {
        this.setStatus(this.mapStateToStatus(event));
      });

      this.cleanupSubscription = () => {
        if (sub && typeof sub.remove === 'function') {
          sub.remove();
        }
      };
      return;
    }

    // 2. Web Browser DOM APIs
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const handleOnline = () => this.setStatus('online');
      const handleOffline = () => this.setStatus('offline');

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
        this.status = navigator.onLine ? 'online' : 'offline';
      }

      this.cleanupSubscription = () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
      return;
    }

    // 3. Fallback for Node test environments without injected provider:
    // Preserve any status already explicitly configured by testing utilities
    if (!this.status) {
      this.status = 'online';
    }
  }

  private resolveNativeExpoNetwork(): NativeNetworkProvider | null {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      // In browser web environment, prefer standard DOM online/offline events
      return null;
    }
    if (
      NativeExpoNetwork &&
      typeof NativeExpoNetwork.getNetworkStateAsync === 'function' &&
      typeof NativeExpoNetwork.addNetworkStateListener === 'function'
    ) {
      return NativeExpoNetwork as NativeNetworkProvider;
    }
    return null;
  }

  private mapStateToStatus(state: NativeNetworkState): NetworkStatus {
    if (state.isConnected === false || state.isInternetReachable === false) {
      return 'offline';
    }
    if (
      state.isConnected === true &&
      (state.isInternetReachable === true || state.isInternetReachable === undefined)
    ) {
      return 'online';
    }
    return 'unknown';
  }

  getStatus(): NetworkStatus {
    return this.status;
  }

  setStatus(newStatus: NetworkStatus): void {
    if (this.status === newStatus) return;
    this.status = newStatus;

    // Sync with TanStack Query onlineManager
    if (newStatus === 'online') {
      onlineManager.setOnline(true);
    } else if (newStatus === 'offline') {
      onlineManager.setOnline(false);
    }

    for (const listener of this.listeners) {
      try {
        listener(newStatus);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  subscribe(listener: NetworkStatusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  reset(): void {
    this.status = 'online';
    this.listeners.clear();
    onlineManager.setOnline(true);
    if (this.cleanupSubscription) {
      this.cleanupSubscription();
      this.cleanupSubscription = null;
    }
    this.customNativeProvider = null;
    this.isInitialized = false;
  }
}

export class NetworkConnectivity {
  private static adapter: DefaultNetworkConnectivityAdapter =
    new DefaultNetworkConnectivityAdapter();

  /**
   * Initializes network connectivity listeners. Idempotent: multiple calls are safe.
   */
  static initialize(): void {
    this.adapter.initialize();
  }

  /**
   * Retrieves the current connectivity status ('online' | 'offline' | 'unknown').
   */
  static getNetworkStatus(): NetworkStatus {
    return this.adapter.getStatus();
  }

  /**
   * Returns true if device is confirmed online.
   */
  static isOnline(): boolean {
    return this.adapter.getStatus() === 'online';
  }

  /**
   * Returns true if device is confirmed offline.
   */
  static isOffline(): boolean {
    return this.adapter.getStatus() === 'offline';
  }

  /**
   * Subscribes to connectivity status transitions (e.g. offline -> online).
   */
  static subscribeNetworkStatus(listener: NetworkStatusListener): () => void {
    return this.adapter.subscribe(listener);
  }

  /**
   * Sets connectivity state directly for testing.
   */
  static setNetworkStatusForTesting(status: NetworkStatus): void {
    this.adapter.setStatus(status);
  }

  /**
   * Injects a mock native network provider for native connectivity testing.
   */
  static setNativeNetworkProviderForTesting(
    provider: NativeNetworkProvider | null
  ): void {
    this.adapter.setNativeProviderForTesting(provider);
  }

  /**
   * Resets network connectivity state to default online and cleans up subscriptions.
   */
  static resetForTesting(): void {
    this.adapter.reset();
  }
}
