import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Modal } from 'react-native';
import { Slot } from 'expo-router';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { queryClient } from '../src/config/query-client';
import { asyncStoragePersister, CACHE_BUSTER_VERSION } from '../src/config/query-persister';
import { RootErrorBoundary } from '../src/components/common/RootErrorBoundary';
import { useAuthStore } from '../src/stores/auth-store';
import { usePreferencesStore } from '../src/stores/preferences-store';
import { useRecoveryInit } from '../src/hooks/use-recovery-init';
import { SecurityGateSplash } from '../src/components/security/SecurityGateSplash';
import { FailClosedSecurityBlockScreen } from '../src/components/security/FailClosedSecurityBlockScreen';
import { RecoveryBanner } from '../src/components/security/RecoveryBanner';
import { PrivacyShieldOverlay } from '../src/components/security/PrivacyShieldOverlay';
import { DevWebBanner } from '../src/components/common/DevWebBanner';
import '../global.css';

let GestureHandlerRootView: any = View;
try {
  const gh = require('react-native-gesture-handler');
  if (gh && gh.GestureHandlerRootView) {
    GestureHandlerRootView = gh.GestureHandlerRootView;
  }
} catch {
  GestureHandlerRootView = View;
}

let NetworkLogger: any = null;
if (__DEV__) {
  try {
    NetworkLogger = require('react-native-network-logger').default;
    const { startNetworkLogging } = require('react-native-network-logger');
    startNetworkLogging();
  } catch {
    NetworkLogger = null;
  }
}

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

const CACHE_BUSTER = CACHE_BUSTER_VERSION;

export default function RootLayout() {
  const { colorScheme, setColorScheme } = useColorScheme();
  const theme = usePreferencesStore((state) => state.theme) || usePreferencesStore.getState().theme;
  const isPreferencesHydrated = usePreferencesStore((state) => state.isHydrated) || usePreferencesStore.getState().isHydrated;
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const isAuthLoading = useAuthStore((state) => state.isLoading) && useAuthStore.getState().isLoading;
  const { isInitialized, fatalBlock, fatalReason, pendingRecord } = useRecoveryInit();
  const [isBackgrounded, setIsBackgrounded] = useState(false);
  const [showNetworkLogger, setShowNetworkLogger] = useState(false);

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
    <RootErrorBoundary>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: asyncStoragePersister,
          maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days offline cache
          buster: CACHE_BUSTER,
          dehydrateOptions: {
            shouldDehydrateQuery: (query) => {
              // STRICT FINANCIAL PRIVACY INVARIANT:
              // Never persist private financial balances, ledgers, transfers, transactions, or KYC to local storage!
              const rootKey = Array.isArray(query.queryKey) ? query.queryKey[0] : query.queryKey;
              const sensitiveKeys = ['wallet', 'transfers', 'transactions', 'kyc', 'notifications', 'beneficiaries', 'user'];
              if (typeof rootKey === 'string' && sensitiveKeys.includes(rootKey)) {
                return false;
              }
              return true;
            }
          }
        }}
        onSuccess={() => {
          if (__DEV__) {
            console.log('✅ [QueryClient] Offline cache restored from local storage');
          }
          // Clear stale error states persisted from previous sessions
          queryClient.resetQueries({
            predicate: (query) => query.state.status === 'error'
          });
        }}
      >
        <GestureHandlerRootView style={{ flex: 1 }}>
          <SafeAreaProvider>
            <StatusBar style={statusBarStyle} />
            <DevWebBanner />
            {pendingRecord && <RecoveryBanner testID="recovery-banner" record={pendingRecord} />}
            {isBackgrounded && <PrivacyShieldOverlay testID="privacy-shield-overlay" />}
            <Slot />

            {/* In-App Network Logger for Mobile Testing in DEV */}
            {__DEV__ && NetworkLogger && (
              <>
                <TouchableOpacity
                  onPress={() => setShowNetworkLogger(true)}
                  style={{
                    position: 'absolute',
                    bottom: 110,
                    right: 16,
                    backgroundColor: '#1E1B4B',
                    borderColor: '#4338CA',
                    borderWidth: 1,
                    borderBottomWidth: 3,
                    borderBottomColor: '#312E81',
                    borderRadius: 20,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    zIndex: 9999,
                    elevation: 10,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.35,
                    shadowRadius: 6
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={{ color: '#C7D2FE', fontSize: 11, fontWeight: '800' }}>
                    🌐 Logs
                  </Text>
                </TouchableOpacity>

                <Modal
                  visible={showNetworkLogger}
                  animationType="slide"
                  onRequestClose={() => setShowNetworkLogger(false)}
                >
                  <View style={{ flex: 1, backgroundColor: '#0B0F19', paddingTop: 40 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        borderBottomWidth: 1,
                        borderBottomColor: '#1F2937'
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' }}>
                        FinFlow Network Inspector
                      </Text>
                      <TouchableOpacity
                        onPress={() => setShowNetworkLogger(false)}
                        style={{
                          backgroundColor: '#374151',
                          paddingHorizontal: 14,
                          paddingVertical: 6,
                          borderRadius: 8
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 12 }}>
                          Close ✕
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <NetworkLogger theme="dark" />
                  </View>
                </Modal>
              </>
            )}
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </PersistQueryClientProvider>
    </RootErrorBoundary>
  );
}
