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
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/auth-store';
import { usePreferencesStore } from '../../src/stores/preferences-store';
import { useWalletQuery } from '../../src/hooks/use-wallet';
import { useTransactionsQuery } from '../../src/hooks/use-transactions';
import { useNotificationsQuery } from '../../src/hooks/use-notifications';
import { BalanceCard } from '../../src/components/wallet/BalanceCard';
import { AddMoneyModal } from '../../src/components/wallet/AddMoneyModal';
import { TransactionCard } from '../../src/components/transactions/TransactionCard';
import { Button } from '../../src/components/common/Button';

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP'];

export default function DashboardScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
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

  // Unified Transactions feed (recent 5 activity items)
  const {
    data: txData,
    isLoading: isTxLoading,
    refetch: refetchTransactions
  } = useTransactionsQuery({ limit: 5 });

  // Notifications feed for badge
  const {
    data: notifData,
    refetch: refetchNotifications
  } = useNotificationsQuery({ limit: 1 });

  const unreadNotifCount = notifData?.unreadCount || 0;
  const recentTransactions = txData?.transactions || [];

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

  const isVerified = user?.kycStatus === 'VERIFIED';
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
        contentContainerClassName="px-4 sm:px-6 md:px-8 py-5 pb-14 max-w-4xl mx-auto w-full"
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
              refetchTransactions();
              refetchNotifications();
            }}
            tintColor="#6366F1"
            colors={['#6366F1']}
          />
        }
      >
        {/* Top Header: Profile Avatar, Welcome, Bell, and KYC Pill */}
        <View className="flex-row justify-between items-center mb-6 pt-1">
          <View className="flex-row items-center flex-1 mr-3">
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/profile')}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              className="w-12 h-12 rounded-2xl bg-indigo-600/10 dark:bg-indigo-600/20 border border-indigo-500/20 items-center justify-center mr-3.5 shadow-sm active:opacity-75"
            >
              <Text className="text-indigo-600 dark:text-indigo-400 text-base font-black">
                {userInitials}
              </Text>
            </TouchableOpacity>

            <View className="flex-1">
              <Text className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                Welcome back,
              </Text>
              <Text
                className="text-slate-900 dark:text-white text-xl font-black tracking-tight"
                numberOfLines={1}
              >
                {user?.fullName || 'FinFlow User'}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center">
            {/* Notification Bell */}
            <TouchableOpacity
              onPress={() => router.push('/(protected)/notifications')}
              accessibilityRole="button"
              accessibilityLabel="View notifications"
              className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 items-center justify-center mr-2 shadow-sm relative active:opacity-75"
            >
              <Ionicons name="notifications-outline" size={17} color="#6366F1" />
              {unreadNotifCount > 0 && (
                <View className="absolute -top-1 -right-1 bg-rose-500 rounded-full min-w-[16px] h-4 items-center justify-center px-1">
                  <Text className="text-white text-[9px] font-black">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {/* KYC Status Pill */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="View KYC verification status"
              onPress={() => router.push('/(tabs)/profile')}
              className={`flex-row items-center px-3 py-1.5 rounded-full border ${
                isVerified
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-amber-500/10 border-amber-500/30'
              }`}
            >
              <Ionicons
                name={isVerified ? 'shield-checkmark' : 'alert-circle'}
                size={14}
                color={isVerified ? '#10B981' : '#F59E0B'}
                style={{ marginRight: 4 }}
              />
              <Text
                className={`text-xs font-black uppercase ${
                  isVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {isVerified ? 'Verified' : 'Tier 1'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Upgrade Limits Banner if Unverified */}
        {!isVerified && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Upgrade your daily transfer limit"
            onPress={() => router.push('/(tabs)/profile')}
            className="w-full bg-gradient-to-r bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 mb-6 flex-row items-center justify-between active:opacity-80 shadow-sm"
          >
            <View className="flex-row items-center flex-1 mr-3">
              <View className="w-10 h-10 rounded-xl bg-amber-500/20 items-center justify-center mr-3">
                <Ionicons name="sparkles" size={20} color="#F59E0B" />
              </View>
              <View className="flex-1">
                <Text className="text-amber-600 dark:text-amber-300 text-xs font-bold uppercase tracking-wider">
                  Expand Daily Limits
                </Text>
                <Text className="text-slate-600 dark:text-slate-300 text-xs mt-0.5 font-medium leading-snug">
                  Upgrade from $1,000 to $10,000/day with identity verification.
                </Text>
              </View>
            </View>
            <View className="bg-amber-500/20 px-3 py-1.5 rounded-xl border border-amber-500/30">
              <Text className="text-amber-700 dark:text-amber-300 text-xs font-black">
                Verify →
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Loading State */}
        {isLoading && (
          <View
            accessibilityLiveRegion="polite"
            className="p-12 items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl mb-6 shadow-sm"
          >
            <ActivityIndicator size="large" color="#6366F1" className="mb-3" />
            <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
              Syncing multi-currency balances...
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
              Unable to sync wallet
            </Text>
            <Text className="text-slate-600 dark:text-slate-300 text-xs mb-4 leading-relaxed font-medium">
              {(error as any)?.message || 'Could not connect to the backend server. Please verify your connection.'}
            </Text>
            <Button
              title="Retry Sync"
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

            {/* Quick Actions Bar */}
            <View className="mb-8">
              <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider mb-3.5 ml-1">
                Quick Operations
              </Text>
              <View className="flex-row gap-3">
                {/* Add Money Action */}
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Add Money"
                  onPress={() => openDeposit(primaryCurrency)}
                  className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-300 dark:border-b-slate-950 p-4 rounded-2xl items-center shadow-md active:opacity-75"
                >
                  <View className="w-12 h-12 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/25 border-b-2 items-center justify-center mb-2 shadow-sm">
                    <Ionicons name="add" size={24} color="#6366F1" />
                  </View>
                  <Text className="text-slate-900 dark:text-white text-xs font-black tracking-tight">
                    Add Money
                  </Text>
                  <Text className="text-slate-400 text-[10px] font-semibold mt-0.5">
                    Deposit
                  </Text>
                </TouchableOpacity>

                {/* Transfer Action */}
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Transfer Money"
                  onPress={() => router.push('/(tabs)/transfer')}
                  className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-300 dark:border-b-slate-950 p-4 rounded-2xl items-center shadow-md active:opacity-75"
                >
                  <View className="w-12 h-12 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/25 border-b-2 items-center justify-center mb-2 shadow-sm">
                    <Ionicons name="paper-plane" size={20} color="#10B981" />
                  </View>
                  <Text className="text-slate-900 dark:text-white text-xs font-black tracking-tight">
                    Send
                  </Text>
                  <Text className="text-slate-400 text-[10px] font-semibold mt-0.5">
                    Transfer
                  </Text>
                </TouchableOpacity>

                {/* Exchange Action */}
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Exchange Currencies"
                  onPress={() => router.push('/(tabs)/exchange')}
                  className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-300 dark:border-b-slate-950 p-4 rounded-2xl items-center shadow-md active:opacity-75"
                >
                  <View className="w-12 h-12 rounded-2xl bg-cyan-500/10 dark:bg-cyan-500/20 border border-cyan-500/25 border-b-2 items-center justify-center mb-2 shadow-sm">
                    <Ionicons name="swap-horizontal" size={22} color="#06B6D4" />
                  </View>
                  <Text className="text-slate-900 dark:text-white text-xs font-black tracking-tight">
                    Exchange
                  </Text>
                  <Text className="text-slate-400 text-[10px] font-semibold mt-0.5">
                    Convert
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Multi-Currency Balances Section */}
            <View>
              <View className="flex-row justify-between items-center mb-3 px-1">
                <Text className="text-slate-900 dark:text-white text-base font-extrabold tracking-tight">
                  Multi-Currency Wallets
                </Text>
                <View className="bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700">
                  <Text className="text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                    4 Accounts
                  </Text>
                </View>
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

            {/* Recent Activity Section */}
            <View className="mt-8 mb-4">
              <View className="flex-row justify-between items-center mb-3 px-1">
                <Text className="text-slate-900 dark:text-white text-base font-extrabold tracking-tight">
                  Recent Activity
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="See all transactions"
                  onPress={() => router.push('/(protected)/transactions' as any)}
                  className="flex-row items-center py-1 px-2 -mr-2 active:opacity-70"
                >
                  <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold mr-1">
                    See All
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color="#6366F1" />
                </TouchableOpacity>
              </View>

              {isTxLoading ? (
                <View className="py-6 items-center">
                  <ActivityIndicator size="small" color="#6366F1" />
                </View>
              ) : recentTransactions.length === 0 ? (
                <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 items-center">
                  <View className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center mb-2">
                    <Ionicons name="receipt-outline" size={20} color="#94A3B8" />
                  </View>
                  <Text className="text-slate-700 dark:text-slate-200 text-xs font-bold mb-1">
                    No transactions yet
                  </Text>
                  <Text className="text-slate-400 text-[11px] text-center">
                    Add money or make your first transfer to see activity here.
                  </Text>
                </View>
              ) : (
                recentTransactions.map((tx) => (
                  <TransactionCard
                    key={tx.id}
                    transaction={tx}
                    onPress={() => router.push(`/(protected)/transactions/${tx.id}` as any)}
                  />
                ))
              )}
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
