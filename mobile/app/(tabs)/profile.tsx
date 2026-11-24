import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  RefreshControl,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'nativewind';
import { useAuthStore } from '../../src/stores/auth-store';
import { usePreferencesStore } from '../../src/stores/preferences-store';
import { useKycStatusQuery } from '../../src/hooks/use-kyc';
import { KycTierCard } from '../../src/components/kyc/KycTierCard';
import { KycLimitGauge } from '../../src/components/kyc/KycLimitGauge';
import { KycDocumentModal } from '../../src/components/kyc/KycDocumentModal';
import { CurrencyCode } from '../../src/types/money.types';
import { formatMinorUnits } from '../../src/utils/money';

const SUPPORTED_CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'EGP'];

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { colorScheme, setColorScheme } = useColorScheme();
  const {
    activeCurrency,
    setActiveCurrency,
    biometricsEnabled,
    setBiometricsEnabled,
    theme,
    setTheme
  } = usePreferencesStore();

  const isDark = colorScheme ? colorScheme === 'dark' : theme !== 'light';

  const [isVerificationModalVisible, setIsVerificationModalVisible] = useState(false);
  const [selectedLimitCurrency, setSelectedLimitCurrency] = useState<CurrencyCode>(activeCurrency || 'USD');

  const {
    data: kycData,
    isLoading: isKycLoading,
    isRefetching: isKycRefetching,
    refetch: refetchKyc
  } = useKycStatusQuery();

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const handleThemeChange = (newTheme: 'light' | 'dark') => {
    setColorScheme(newTheme);
    setTheme(newTheme);
  };

  const handleToggleTheme = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    handleThemeChange(nextTheme);
  };

  // Selected currency limits from backend response
  const currencyLimits = kycData?.limits?.[selectedLimitCurrency];

  const currentDailyUsageCents = currencyLimits?.currentDailyUsageCents || '0';
  const dailyLimitCents = currencyLimits?.dailyLimitCents || '0';
  const formattedDailyLimit = currencyLimits?.formattedDailyLimit || formatMinorUnits(dailyLimitCents, selectedLimitCurrency);
  const formattedDailyUsage = formatMinorUnits(currentDailyUsageCents, selectedLimitCurrency);
  const formattedRemainingDaily = currencyLimits?.formattedRemainingDaily || formatMinorUnits(
    BigInt(dailyLimitCents) > BigInt(currentDailyUsageCents)
      ? BigInt(dailyLimitCents) - BigInt(currentDailyUsageCents)
      : 0n,
    selectedLimitCurrency
  );

  const currentMonthlyUsageCents = currencyLimits?.currentMonthlyUsageCents || '0';
  const monthlyLimitCents = currencyLimits?.monthlyLimitCents || '0';
  const formattedMonthlyLimit = currencyLimits?.formattedMonthlyLimit || formatMinorUnits(monthlyLimitCents, selectedLimitCurrency);
  const formattedMonthlyUsage = formatMinorUnits(currentMonthlyUsageCents, selectedLimitCurrency);
  const formattedRemainingMonthly = currencyLimits?.formattedRemainingMonthly || formatMinorUnits(
    BigInt(monthlyLimitCents) > BigInt(currentMonthlyUsageCents)
      ? BigInt(monthlyLimitCents) - BigInt(currentMonthlyUsageCents)
      : 0n,
    selectedLimitCurrency
  );

  const formattedPerTx = currencyLimits?.formattedPerTransactionLimit || formatMinorUnits(
    currencyLimits?.perTransactionLimitCents || '0',
    selectedLimitCurrency
  );

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      <ScrollView
        contentContainerClassName="p-5 pb-12 max-w-4xl mx-auto w-full"
        refreshControl={
          <RefreshControl
            refreshing={isKycRefetching}
            onRefresh={() => { refetchKyc(); }}
            tintColor="#6366F1"
            colors={['#6366F1']}
          />
        }
      >
        {/* User Profile Identity Section */}
        <View className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 mb-5 shadow-sm dark:shadow-lg">
          <View className="flex-row items-center mb-4">
            <View className="w-13 h-13 rounded-2xl bg-indigo-600/10 dark:bg-indigo-600/20 border border-indigo-500/20 dark:border-indigo-500/30 justify-center items-center mr-4">
              <Text className="text-indigo-600 dark:text-indigo-400 text-2xl font-black">
                {user?.fullName?.charAt(0)?.toUpperCase() || 'U'}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-slate-900 dark:text-white text-lg font-bold tracking-tight">
                {user?.fullName || 'FinFlow User'}
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{user?.email}</Text>
            </View>

            {/* Quick Dark/Light Toggle Button */}
            <TouchableOpacity
              testID="theme-toggle-quick-button"
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode`}
              onPress={handleToggleTheme}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              className="flex-row items-center px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 active:opacity-60"
            >
              <Ionicons
                name={isDark ? 'sunny' : 'moon'}
                size={14}
                color={isDark ? '#F59E0B' : '#6366F1'}
              />
              <Text className="text-[11px] font-bold ml-1.5 text-slate-800 dark:text-slate-200">
                {isDark ? 'Light' : 'Dark'}
              </Text>
            </TouchableOpacity>
          </View>

          <View className="border-t border-slate-100 dark:border-slate-800 pt-3 flex-row justify-between">
            <View>
              <Text className="text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider">Account ID</Text>
              <Text className="text-slate-700 dark:text-slate-300 text-xs font-mono mt-0.5">
                {user?.id ? `${user.id.slice(0, 8)}...${user.id.slice(-4)}` : 'N/A'}
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider">Member Since</Text>
              <Text className="text-slate-700 dark:text-slate-300 text-xs mt-0.5 font-medium">
                {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '2026'}
              </Text>
            </View>
          </View>
        </View>

        {/* KYC Verification & Tier Status Card */}
        {isKycLoading ? (
          <View className="p-6 items-center">
            <ActivityIndicator size="small" color="#6366F1" />
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-2">Loading verification status...</Text>
          </View>
        ) : (
          <KycTierCard
            tier={kycData?.tier || 'UNVERIFIED'}
            status={kycData?.status || user?.kycStatus || 'NOT_STARTED'}
            documentType={kycData?.documentType}
            documentRefMasked={kycData?.documentRefMasked}
            onOpenVerification={() => setIsVerificationModalVisible(true)}
          />
        )}

        {/* Transaction Limits Section */}
        <View className="mb-6">
          <View className="mb-3 px-1">
            <Text className="text-slate-900 dark:text-white text-lg font-bold tracking-tight">
              Transaction & Exchange Limits
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              Regulatory transfer & exchange ceilings applied in UTC calendar windows.
            </Text>
          </View>

          {/* Currency Switcher */}
          <View className="flex-row gap-2 mb-4">
            {SUPPORTED_CURRENCIES.map((curr) => {
              const isSelected = selectedLimitCurrency === curr;
              return (
                <TouchableOpacity
                  key={curr}
                  accessibilityRole="button"
                  accessibilityLabel={`View limits in ${curr}`}
                  onPress={() => setSelectedLimitCurrency(curr)}
                  className={`flex-1 py-2.5 rounded-xl border items-center ${
                    isSelected
                      ? 'bg-indigo-600/10 dark:bg-indigo-600/20 border-indigo-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 active:bg-slate-100 dark:active:bg-slate-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      isSelected
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {curr}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Per-Transaction Limit Box */}
          <View className="bg-white dark:bg-slate-900/90 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-3 flex-row justify-between items-center shadow-sm">
            <View>
              <Text className="text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                Per-Transaction Limit
              </Text>
              <Text className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">
                Maximum amount per individual transfer or conversion
              </Text>
            </View>
            <Text className="text-slate-900 dark:text-slate-100 text-base font-bold">
              {formattedPerTx}
            </Text>
          </View>

          {/* Daily Limit Gauge (UI-only presentation) */}
          <KycLimitGauge
            label="Daily Transfer & Exchange Quota"
            usageCents={currentDailyUsageCents}
            limitCents={dailyLimitCents}
            formattedUsage={formattedDailyUsage}
            formattedLimit={formattedDailyLimit}
            formattedRemaining={formattedRemainingDaily}
            currency={selectedLimitCurrency}
          />

          {/* Monthly Limit Gauge (UI-only presentation) */}
          <KycLimitGauge
            label="Monthly Transfer & Exchange Quota"
            usageCents={currentMonthlyUsageCents}
            limitCents={monthlyLimitCents}
            formattedUsage={formattedMonthlyUsage}
            formattedLimit={formattedMonthlyLimit}
            formattedRemaining={formattedRemainingMonthly}
            currency={selectedLimitCurrency}
          />
        </View>

        {/* Security & Preferences Section */}
        <View className="bg-white dark:bg-slate-900/90 rounded-3xl p-5 mb-6 border border-slate-200 dark:border-slate-800 shadow-sm">
          <Text className="text-slate-900 dark:text-white text-base font-bold mb-4">
            Security & Preferences
          </Text>

          {/* Theme Appearance Mode Toggle */}
          <View className="flex-row justify-between items-center py-3 border-b border-slate-100 dark:border-slate-800">
            <View className="flex-1 mr-4">
              <Text className="text-slate-800 dark:text-slate-200 text-sm font-semibold">
                Theme Appearance
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
                Switch between Light and Dark interface
              </Text>
            </View>

            <View className="flex-row bg-slate-100 dark:bg-slate-950 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Switch to Light Theme"
                onPress={() => handleThemeChange('light')}
                className={`flex-row items-center px-3.5 py-2 rounded-xl ${
                  !isDark ? 'bg-white' : 'bg-transparent'
                }`}
              >
                <Ionicons
                  name="sunny"
                  size={14}
                  color={!isDark ? '#F59E0B' : '#64748B'}
                />
                <Text
                  className={`text-xs ml-1.5 font-bold ${
                    !isDark ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  Light
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Switch to Dark Theme"
                onPress={() => handleThemeChange('dark')}
                className={`flex-row items-center px-3.5 py-2 rounded-xl ${
                  isDark ? 'bg-slate-800' : 'bg-transparent'
                }`}
              >
                <Ionicons
                  name="moon"
                  size={14}
                  color={isDark ? '#6366F1' : '#64748B'}
                />
                <Text
                  className={`text-xs ml-1.5 font-bold ${
                    isDark ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  Dark
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Biometrics Toggle */}
          <View className="flex-row justify-between items-center py-3 border-b border-slate-100 dark:border-slate-800">
            <View className="flex-1 mr-4">
              <Text className="text-slate-800 dark:text-slate-200 text-sm font-semibold">
                Biometric App Unlock
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
                Prompt Face ID / Fingerprint on application launch
              </Text>
            </View>
            <Switch
              value={biometricsEnabled}
              onValueChange={setBiometricsEnabled}
              trackColor={{ false: '#CBD5E1', true: '#4F46E5' }}
              thumbColor={biometricsEnabled ? '#FFFFFF' : '#F1F5F9'}
            />
          </View>

          {/* Primary Display Currency */}
          <View className="pt-4">
            <Text className="text-slate-800 dark:text-slate-200 text-sm font-semibold mb-1">
              Primary Display Currency
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mb-3">
              Default currency view for wallet balances
            </Text>

            <View className="flex-row gap-2">
              {SUPPORTED_CURRENCIES.map((curr) => {
                const isSelected = activeCurrency === curr;
                return (
                  <TouchableOpacity
                    key={curr}
                    accessibilityRole="button"
                    accessibilityLabel={`Set default display currency to ${curr}`}
                    onPress={() => setActiveCurrency(curr)}
                    className={`flex-1 py-2 rounded-xl border items-center ${
                      isSelected
                        ? 'bg-indigo-600/10 dark:bg-indigo-600/20 border-indigo-500'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 active:bg-slate-100 dark:active:bg-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        isSelected
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {curr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Logout Button */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Log out of FinFlow"
          onPress={handleLogout}
          className="bg-rose-500/10 border border-rose-500/20 rounded-2xl py-3.5 items-center active:bg-rose-500/20"
        >
          <Text className="text-rose-500 dark:text-rose-400 text-sm font-bold">
            Log Out of Account
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* KYC Document Submission Modal */}
      <KycDocumentModal
        visible={isVerificationModalVisible}
        onClose={() => setIsVerificationModalVisible(false)}
        onSuccess={() => refetchKyc()}
      />
    </SafeAreaView>
  );
}
