import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  RefreshControl,
  ActivityIndicator,
  Alert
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
import { EmailVerificationModal } from '../../src/components/profile/EmailVerificationModal';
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
  const [isEmailModalVisible, setIsEmailModalVisible] = useState(false);
  const [selectedLimitCurrency, setSelectedLimitCurrency] = useState<CurrencyCode>(activeCurrency || 'USD');

  const {
    data: kycData,
    isLoading: isKycLoading,
    isRefetching: isKycRefetching,
    refetch: refetchKyc
  } = useKycStatusQuery();

  const handleLogout = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out of your FinFlow account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/(auth)/login');
          }
        }
      ]
    );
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

  const userInitials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'FF';

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      <ScrollView
        contentContainerClassName="p-4 sm:px-6 md:px-8 pb-14 max-w-4xl mx-auto w-full"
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
        <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 mb-5 shadow-sm dark:shadow-none">
          <View className="flex-row items-center mb-5">
            <View className="w-14 h-14 rounded-2xl bg-indigo-600/10 dark:bg-indigo-600/20 border border-indigo-500/20 justify-center items-center mr-4 shadow-sm">
              <Text className="text-indigo-600 dark:text-indigo-400 text-xl font-black">
                {userInitials}
              </Text>
            </View>
            <View className="flex-1 mr-2">
              <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight" numberOfLines={1}>
                {user?.fullName || 'FinFlow User'}
              </Text>
              <View className="flex-row items-center mt-0.5">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium mr-2" numberOfLines={1}>
                  {user?.email}
                </Text>
                {user?.emailVerified ? (
                  <View className="flex-row items-center bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    <Ionicons name="checkmark-circle" size={12} color="#10B981" />
                    <Text className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 ml-1">Verified</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={() => setIsEmailModalVisible(true)}
                    className="flex-row items-center bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full"
                  >
                    <Ionicons name="mail-unread" size={12} color="#F59E0B" />
                    <Text className="text-[10px] font-bold text-amber-600 dark:text-amber-400 ml-1">Verify</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Quick Dark/Light Toggle Button */}
            <TouchableOpacity
              testID="theme-toggle-quick-button"
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode`}
              onPress={handleToggleTheme}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              className="flex-row items-center px-3.5 py-2 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 active:opacity-60"
            >
              <Ionicons
                name={isDark ? 'sunny' : 'moon'}
                size={14}
                color={isDark ? '#F59E0B' : '#6366F1'}
              />
              <Text className="text-[11px] font-extrabold ml-1.5 text-slate-800 dark:text-slate-200">
                {isDark ? 'Light' : 'Dark'}
              </Text>
            </TouchableOpacity>
          </View>

          <View className="border-t border-slate-100 dark:border-slate-800/80 pt-3.5 flex-row justify-between">
            <View>
              <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Account ID</Text>
              <Text className="text-slate-700 dark:text-slate-300 text-xs font-mono mt-0.5">
                {user?.id ? `${user.id.slice(0, 8)}...${user.id.slice(-4)}` : 'N/A'}
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Member Since</Text>
              <Text className="text-slate-700 dark:text-slate-300 text-xs mt-0.5 font-medium">
                {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '2026'}
              </Text>
            </View>
          </View>
        </View>

        {/* KYC Verification & Tier Status Card */}
        {isKycLoading ? (
          <View className="p-8 items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl mb-5 shadow-sm">
            <ActivityIndicator size="small" color="#6366F1" />
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-2.5 font-medium">Loading verification status...</Text>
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
            <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight">
              Transaction & Exchange Limits
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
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
                  className={`flex-1 py-2.5 rounded-xl border items-center transition-all ${
                    isSelected
                      ? 'bg-indigo-600 border-indigo-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 active:bg-slate-100'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      isSelected
                        ? 'text-white'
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
          <View className="bg-white dark:bg-slate-900 rounded-2xl p-4.5 border border-slate-200 dark:border-slate-800 mb-3 flex-row justify-between items-center shadow-sm dark:shadow-none">
            <View>
              <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                Per-Transaction Limit
              </Text>
              <Text className="text-slate-500 text-xs mt-0.5 font-medium">
                Maximum amount per individual transaction
              </Text>
            </View>
            <Text className="text-slate-900 dark:text-slate-100 text-base font-black">
              {formattedPerTx}
            </Text>
          </View>

          {/* Daily Limit Gauge */}
          <KycLimitGauge
            label="Daily Transfer & Exchange Quota"
            usageCents={currentDailyUsageCents}
            limitCents={dailyLimitCents}
            formattedUsage={formattedDailyUsage}
            formattedLimit={formattedDailyLimit}
            formattedRemaining={formattedRemainingDaily}
            currency={selectedLimitCurrency}
          />

          {/* Monthly Limit Gauge */}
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
        <View className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 mb-6 border border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-none">
          <Text className="text-slate-900 dark:text-white text-base font-black tracking-tight mb-4">
            Security & Preferences
          </Text>

          {/* Theme Appearance Mode Toggle */}
          <View className="flex-row justify-between items-center py-3 border-b border-slate-100 dark:border-slate-800">
            <View className="flex-1 mr-4">
              <Text className="text-slate-800 dark:text-slate-200 text-sm font-bold">
                Theme Appearance
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
                Switch between Light and Dark interface
              </Text>
            </View>

            <View className="flex-row bg-slate-100 dark:bg-slate-950 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Switch to Light Theme"
                onPress={() => handleThemeChange('light')}
                className={`flex-row items-center px-3.5 py-2 rounded-xl transition-all ${
                  !isDark ? 'bg-white shadow-sm' : 'bg-transparent'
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
                className={`flex-row items-center px-3.5 py-2 rounded-xl transition-all ${
                  isDark ? 'bg-slate-800 shadow-sm' : 'bg-transparent'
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
          <View className="flex-row justify-between items-center py-3.5 border-b border-slate-100 dark:border-slate-800">
            <View className="flex-1 mr-4">
              <Text className="text-slate-800 dark:text-slate-200 text-sm font-bold">
                Biometric App Unlock
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
                Prompt Face ID / Fingerprint on launch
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
            <Text className="text-slate-800 dark:text-slate-200 text-sm font-bold mb-0.5">
              Primary Display Currency
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mb-3 font-medium">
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
                    className={`flex-1 py-2 rounded-xl border items-center transition-all ${
                      isSelected
                        ? 'bg-indigo-600 border-indigo-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 active:bg-slate-100'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        isSelected
                          ? 'text-white'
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
          className="bg-rose-500/10 border border-rose-500/20 rounded-2xl py-4 items-center active:bg-rose-500/20 flex-row justify-center"
        >
          <Ionicons name="log-out-outline" size={18} color="#F43F5E" style={{ marginRight: 6 }} />
          <Text className="text-rose-600 dark:text-rose-400 text-sm font-bold">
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

      {/* Email Verification Modal */}
      <EmailVerificationModal
        visible={isEmailModalVisible}
        onClose={() => setIsEmailModalVisible(false)}
        userEmail={user?.email}
      />
    </SafeAreaView>
  );
}
