import { create } from 'zustand';
import { CurrencyCode } from '../types/money.types';

interface PreferencesState {
  activeCurrency: CurrencyCode;
  biometricsEnabled: boolean;
  theme: 'light' | 'dark' | 'system';
  setActiveCurrency: (currency: CurrencyCode) => void;
  setBiometricsEnabled: (enabled: boolean) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
}

export const usePreferencesStore = create<PreferencesState>((set) => ({
  activeCurrency: 'USD',
  biometricsEnabled: false,
  theme: 'system',

  setActiveCurrency: (activeCurrency) => set({ activeCurrency }),
  setBiometricsEnabled: (biometricsEnabled) => set({ biometricsEnabled }),
  setTheme: (theme) => set({ theme })
}));
