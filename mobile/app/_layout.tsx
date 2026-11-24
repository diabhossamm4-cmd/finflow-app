import React, { useEffect, useState } from 'react';
import { Slot } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { queryClient } from '../src/config/query-client';
import { useAuthStore } from '../src/stores/auth-store';
import { usePreferencesStore } from '../src/stores/preferences-store';
import { useRecoveryInit } from '../src/hooks/use-recovery-init';
import { SecurityGateSplash } from '../src/components/security/SecurityGateSplash';
import { FailClosedSecurityBlockScreen } from '../src/components/security/FailClosedSecurityBlockScreen';
import { RecoveryBanner } from '../src/components/security/RecoveryBanner';
import { PrivacyShieldOverlay } from '../src/components/security/PrivacyShieldOverlay';
import { DevWebBanner } from '../src/components/common/DevWebBanner';
import '../global.css';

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

export default function RootLayout() {
  const { colorScheme, setColorScheme } = useColorScheme();
  const theme = usePreferencesStore((state) => state.theme);
  const isPreferencesHydrated = usePreferencesStore((state) => state.isHydrated);
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const isAuthLoading = useAuthStore((state) => state.isLoading) && useAuthStore.getState().isLoading;
  const { isInitialized, fatalBlock, fatalReason, pendingRecord } = useRecoveryInit();
  const [isBackgrounded, setIsBackgrounded] = useState(false);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  // Sync theme with NativeWind once preferences are hydrated
  useEffect(() => {
    if (isPreferencesHydrated && theme && (theme === 'light' || theme === 'dark')) {
      setColorScheme(theme);
    }
  }, [theme, isPreferencesHydrated, setColorScheme]);

  const activeScheme = colorScheme || theme || 'dark';
  const statusBarStyle = activeScheme === 'dark' ? 'light' : 'dark';

  // App Backgrounding Privacy Shield: Obscure screen when inactive or in background
  useEffect(() => {
    if (!NativeAppState || typeof NativeAppState.addEventListener !== 'function') {
      return;
    }
    try {
      const subscription = NativeAppState.addEventListener(
        'change',
        (nextAppState: string) => {
          setIsBackgrounded(nextAppState === 'background' || nextAppState === 'inactive');
        }
      );
      return () => {
        if (subscription && typeof subscription.remove === 'function') {
          subscription.remove();
        }
      };
    } catch {
      // Ignore in non-supported test environments
    }
  }, []);

  // 1. Fatal Security Block: For corrupt keystore, quarantine tombstone, or read failure, NEVER mount <Slot />
  if (fatalBlock) {
    return (
      <SafeAreaProvider>
        <StatusBar style={statusBarStyle} />
        <FailClosedSecurityBlockScreen
          testID="security-fatal-block"
          reason={fatalReason || 'SECURITY_INTEGRITY_VIOLATION'}
        />
      </SafeAreaProvider>
    );
  }

  // 2. Startup Gate: Do NOT mount <Slot /> or actionable routes while initializing
  if (!isInitialized || isAuthLoading || !isPreferencesHydrated) {
    return (
      <SafeAreaProvider>
        <StatusBar style={statusBarStyle} />
        <SecurityGateSplash testID="security-gate-splash" />
      </SafeAreaProvider>
    );
  }

  // 3. Initialized Clean or Pending Recovery: Safely mount application tree
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={statusBarStyle} />
        <DevWebBanner />
        {pendingRecord && <RecoveryBanner testID="recovery-banner" record={pendingRecord} />}
        {isBackgrounded && <PrivacyShieldOverlay testID="privacy-shield-overlay" />}
        <Slot />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
