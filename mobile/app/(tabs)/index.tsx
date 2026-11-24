import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../src/stores/auth-store';
import { usePreferencesStore } from '../../src/stores/preferences-store';
import { useWalletQuery } from '../../src/hooks/use-wallet';
import { BalanceCard } from '../../src/components/wallet/BalanceCard';
import { AddMoneyModal } from '../../src/components/wallet/AddMoneyModal';
import { Button } from '../../src/components/common/Button';

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP'];

export default function DashboardScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { activeCurrency } = usePreferencesStore();

  const [addMoneyVisible, setAddMoneyVisible] = useState(false);
  const [selectedCurrencyForDeposit, setSelectedCurrencyForDeposit] = useState<string>('USD');

  // TanStack Query for wallet state (Single source of financial truth)
  const {
    data: wallet,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching
  } = useWalletQuery();

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const openDeposit = (currency = 'USD') => {
    setSelectedCurrencyForDeposit(currency);
    setAddMoneyVisible(true);
  };

  // Find primary balance or fallback to USD / first available
  const balances = wallet?.balances || [];
  const primaryCurrency = activeCurrency || 'USD';
  const primaryBalance = balances.find((b) => b.currency.toUpperCase() === primaryCurrency) ||
    balances.find((b) => b.currency.toUpperCase() === 'USD') || {
      currency: primaryCurrency,
      amountCents: '0',
      formatted: '0.00'
    };

  // Currencies list
  const secondaryBalances = SUPPORTED_CURRENCIES.map((curr) => {
    const existing = balances.find((b) => b.currency.toUpperCase() === curr);
    return existing || {
      currency: curr,
      amountCents: '0',
      formatted: '0.00'
    };
  });

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      <ScrollView
        contentContainerClassName="px-4 sm:px-6 md:px-8 py-6 pb-12 max-w-4xl mx-auto w-full"
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => { refetch(); }}
            tintColor="#6366F1"
            colors={['#6366F1']}
          />
        }
      >
        {/* Top Header: Greeting, KYC Badge & Logout */}
        <View className="flex-row justify-between items-center mb-6 pt-2">
          <View>
            <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Welcome back,
            </Text>
            <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight mt-0.5">
              {user?.fullName || 'FinFlow User'}
            </Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            {/* KYC Status Pill */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="View KYC verification status and limits"
              onPress={() => router.push('/(tabs)/profile')}
              className={`px-3 py-1.5 rounded-full border ${
                user?.kycStatus === 'VERIFIED'
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-amber-500/10 border-amber-500/30'
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  user?.kycStatus === 'VERIFIED' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {user?.kycStatus === 'VERIFIED' ? '✓ VERIFIED' : '⚠ UNVERIFIED'}
              </Text>
            </TouchableOpacity>

            {/* Logout Button */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Log out of FinFlow"
              onPress={handleLogout}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-1.5 px-3.5 rounded-xl active:bg-slate-100 dark:active:bg-slate-800 shadow-sm dark:shadow-none"
            >
              <Text className="text-rose-500 dark:text-rose-400 text-xs font-bold">
                Logout
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Unverified Limit Upgrade Callout Banner */}
        {user?.kycStatus !== 'VERIFIED' && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Upgrade your daily transfer limit to $10,000"
            onPress={() => router.push('/(tabs)/profile')}
            className="w-full bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 mb-6 flex-row items-center justify-between active:bg-amber-500/15"
          >
            <View className="flex-1 mr-3">
              <Text className="text-amber-600 dark:text-amber-300 text-sm font-bold">
                Upgrade Your Daily Limit
              </Text>
              <Text className="text-slate-600 dark:text-slate-300 text-xs mt-0.5 font-medium">
                Tier 1 is limited to $1,000/day. Complete identity verification to unlock $10,000.
              </Text>
            </View>
            <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-black">Verify →</Text>
          </TouchableOpacity>
        )}

        {/* Loading State */}
        {isLoading && (
          <View
            accessibilityLiveRegion="polite"
            className="p-10 items-center justify-center bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-3xl mb-6 shadow-sm dark:shadow-none"
          >
            <ActivityIndicator size="large" color="#6366F1" className="mb-3" />
            <Text className="text-slate-500 dark:text-slate-400 text-sm font-medium">
              Loading multi-currency balances...
            </Text>
          </View>
        )}

        {/* Error State with Retry */}
        {isError && (
          <View
            accessibilityLiveRegion="assertive"
            className="bg-rose-500/10 border border-rose-500/30 rounded-3xl p-6 mb-6"
          >
            <Text className="text-rose-500 dark:text-rose-400 text-lg font-bold mb-1.5">
              Failed to load wallet
            </Text>
            <Text className="text-slate-600 dark:text-slate-300 text-xs mb-4 leading-relaxed font-medium">
              {(error as any)?.message || 'Could not connect to the backend server. Please check your connection and retry.'}
            </Text>
            <Button
              title="Retry Wallet Load"
              variant="outline"
              onPress={() => refetch()}
            />
          </View>
        )}

        {/* Wallet Content (when loaded or refetching) */}
        {!isLoading && !isError && (
          <>
            {/* Primary Currency Card */}
            <BalanceCard
              currency={primaryBalance.currency}
              amountCents={primaryBalance.amountCents}
              formatted={primaryBalance.formatted}
              isPrimary={true}
              onAddMoney={() => openDeposit(primaryBalance.currency)}
            />

            {/* Quick Actions */}
            <View className="mb-8">
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-3 ml-1">
                Quick Actions
              </Text>
              <View className="flex-row gap-3">
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Add Money"
                  onPress={() => openDeposit(primaryCurrency)}
                  className="flex-1 bg-white dark:bg-slate-900/90 border border-indigo-500/30 dark:border-indigo-500/40 p-4 rounded-2xl items-center active:bg-indigo-50 dark:active:bg-indigo-600/10 shadow-sm"
                >
                  <Text className="text-indigo-600 dark:text-indigo-400 text-2xl font-black mb-1">
                    +
                  </Text>
                  <Text className="text-slate-900 dark:text-white text-xs sm:text-sm font-bold tracking-tight">
                    Add Money
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Transfer Money"
                  onPress={() => router.push('/(tabs)/transfer')}
                  className="flex-1 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl items-center active:bg-slate-50 dark:active:bg-slate-800 shadow-sm"
                >
                  <Text className="text-emerald-600 dark:text-emerald-400 text-2xl font-black mb-1">
                    ↗
                  </Text>
                  <Text className="text-slate-900 dark:text-white text-xs sm:text-sm font-bold tracking-tight">
                    Transfer
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Exchange Currencies"
                  onPress={() => router.push('/(tabs)/exchange')}
                  className="flex-1 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl items-center active:bg-slate-50 dark:active:bg-slate-800 shadow-sm"
                >
                  <Text className="text-cyan-600 dark:text-cyan-400 text-2xl font-black mb-1">
                    ⇄
                  </Text>
                  <Text className="text-slate-900 dark:text-white text-xs sm:text-sm font-bold tracking-tight">
                    Exchange
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Multi-Currency Balances Section */}
            <View>
              <View className="flex-row justify-between items-center mb-3.5 px-1">
                <Text className="text-slate-900 dark:text-white text-lg font-bold tracking-tight">
                  Multi-Currency Wallets
                </Text>
                <Text className="text-slate-500 text-xs font-semibold">
                  4 Currencies
                </Text>
              </View>

              {secondaryBalances.map((bal) => (
                <BalanceCard
                  key={bal.currency}
                  currency={bal.currency}
                  amountCents={bal.amountCents}
                  formatted={bal.formatted}
                  isPrimary={false}
                  onAddMoney={() => openDeposit(bal.currency)}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {/* Add Money Deposit Modal */}
      <AddMoneyModal
        visible={addMoneyVisible}
        onClose={() => setAddMoneyVisible(false)}
        initialCurrency={selectedCurrencyForDeposit}
      />
    </SafeAreaView>
  );
}
