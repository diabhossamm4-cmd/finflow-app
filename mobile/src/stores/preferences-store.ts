import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import { CurrencyCode } from '../types/money.types';

let SecureStore: any = null;
try {
  SecureStore = require('expo-secure-store');
} catch {
  SecureStore = null;
}

let nativeWindColorScheme: any = null;
try {
  nativeWindColorScheme = require('nativewind').colorScheme;
} catch {
  nativeWindColorScheme = null;
}

function syncNativeWind(theme: 'light' | 'dark' | 'system') {
  try {
    if (theme === 'light' || theme === 'dark') {
      if (nativeWindColorScheme && typeof nativeWindColorScheme.set === 'function') {
        nativeWindColorScheme.set(theme);
      }
    }
  } catch {
    // Ignore in non-UI environments
  }
}

const memoryStore = new Map<string, string>();

const PreferencesStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        return window.localStorage.getItem(name);
      } catch {
        return memoryStore.get(name) || null;
      }
    }
    if (SecureStore && typeof SecureStore.getItemAsync === 'function') {
      try {
        return await SecureStore.getItemAsync(name);
      } catch {
        return memoryStore.get(name) || null;
      }
    }
    return memoryStore.get(name) || null;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.setItem(name, value);
        return;
      } catch {
        memoryStore.set(name, value);
        return;
      }
    }
    if (SecureStore && typeof SecureStore.setItemAsync === 'function') {
      try {
        await SecureStore.setItemAsync(name, value);
        return;
      } catch {
        memoryStore.set(name, value);
        return;
      }
    }
    memoryStore.set(name, value);
  },
  removeItem: async (name: string): Promise<void> => {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.removeItem(name);
        return;
      } catch {
        memoryStore.delete(name);
        return;
      }
    }
    if (SecureStore && typeof SecureStore.deleteItemAsync === 'function') {
      try {
        await SecureStore.deleteItemAsync(name);
        return;
      } catch {
        memoryStore.delete(name);
        return;
      }
    }
    memoryStore.delete(name);
  }
};

interface PreferencesState {
  activeCurrency: CurrencyCode;
  biometricsEnabled: boolean;
  theme: 'light' | 'dark' | 'system';
  isHydrated: boolean;
  setActiveCurrency: (currency: CurrencyCode) => void;
  setBiometricsEnabled: (enabled: boolean) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setHydrated: (isHydrated: boolean) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      activeCurrency: 'USD',
      biometricsEnabled: false,
      theme: 'dark',
      isHydrated: false,

      setActiveCurrency: (activeCurrency) => set({ activeCurrency }),
      setBiometricsEnabled: (biometricsEnabled) => set({ biometricsEnabled }),
      setTheme: (theme) => {
        set({ theme });
        syncNativeWind(theme);
      },
      setHydrated: (isHydrated) => set({ isHydrated })
    }),
    {
      name: 'finflow_user_preferences',
      storage: createJSONStorage(() => PreferencesStorage),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHydrated(true);
          if (state.theme) {
            syncNativeWind(state.theme);
          }
        } else {
          usePreferencesStore.getState().setHydrated(true);
        }
      }
    }
  )
);

if (typeof setTimeout !== 'undefined') {
  setTimeout(() => {
    if (!usePreferencesStore.getState().isHydrated) {
      usePreferencesStore.getState().setHydrated(true);
    }
  }, 500);
}
