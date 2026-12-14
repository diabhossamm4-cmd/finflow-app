import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTransactionsQuery } from '../../../src/hooks/use-transactions';
import { TransactionCard } from '../../../src/components/transactions/TransactionCard';
import { TransactionItem } from '../../../src/types/transaction.types';

const TYPE_FILTERS = [
  { label: 'All', value: undefined },
  { label: 'Deposits', value: 'DEPOSIT' },
  { label: 'Exchanges', value: 'EXCHANGE' },
  { label: 'Transfers', value: 'TRANSFER' }
];

const CURRENCY_FILTERS = ['ALL', 'USD', 'EUR', 'GBP', 'EGP'];
const STATUS_FILTERS = [
  { label: 'All statuses', value: undefined },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Processing', value: 'PROCESSING' },
  { label: 'Failed', value: 'FAILED' },
  { label: 'Cancelled', value: 'CANCELLED' },
  { label: 'Reversed', value: 'REVERSED' }
];

export default function TransactionsHistoryScreen() {
  const router = useRouter();
  const [selectedType, setSelectedType] = useState<string | undefined>(undefined);
  const [selectedCurrency, setSelectedCurrency] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string | undefined>(undefined);
  const [pageOffset, setPageOffset] = useState<number>(0);
  const pageSize = 20;

  const currencyParam = selectedCurrency === 'ALL' ? undefined : selectedCurrency;

  const { data, isLoading, isError, error, refetch, isRefetching } = useTransactionsQuery({
    type: selectedType,
    currency: currencyParam,
    status: selectedStatus,
    limit: pageSize,
    offset: pageOffset
  });

  const transactions = data?.transactions || [];
  const pagination = data?.pagination;
  const hasMore = pagination?.hasMore || false;
  const total = pagination?.total || 0;

  const handleNextPage = () => {
    if (hasMore) {
      setPageOffset((prev) => prev + pageSize);
    }
  };

  const handlePrevPage = () => {
    if (pageOffset > 0) {
      setPageOffset((prev) => Math.max(prev - pageSize, 0));
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <View className="px-4 py-3 flex-row items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <View className="flex-row items-center">
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 items-center justify-center mr-3"
          >
            <Ionicons name="arrow-back" size={20} color="#6366F1" />
          </TouchableOpacity>
          <View>
            <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight">
              Activity & History
            </Text>
            <Text className="text-slate-400 text-xs font-semibold">
              {total} Total Transactions
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => {
            setPageOffset(0);
            refetch();
          }}
          className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 items-center justify-center"
        >
          <Ionicons name="refresh" size={18} color="#64748B" />
        </TouchableOpacity>
      </View>

      {/* Filter Chips Bar */}
      <View className="bg-white dark:bg-slate-900 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
        {/* Type Filters */}
        <View className="flex-row gap-2 mb-2">
          {TYPE_FILTERS.map((f) => {
            const active = selectedType === f.value;
            return (
              <TouchableOpacity
                key={f.label}
                onPress={() => {
                  setSelectedType(f.value);
                  setPageOffset(0);
                }}
                className={`px-3 py-1.5 rounded-full border ${
                  active
                    ? 'bg-indigo-600 border-indigo-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    active ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Currency Filters */}
        <View className="flex-row gap-1.5">
          {CURRENCY_FILTERS.map((curr) => {
            const active = selectedCurrency === curr;
            return (
              <TouchableOpacity
                key={curr}
                onPress={() => {
                  setSelectedCurrency(curr);
                  setPageOffset(0);
                }}
                className={`px-2.5 py-1 rounded-lg border ${
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500'
                    : 'bg-transparent border-transparent'
                }`}
              >
                <Text
                  className={`text-[11px] font-bold ${
                    active ? 'text-indigo-600 dark:text-indigo-400 font-black' : 'text-slate-400'
                  }`}
                >
                  {curr}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView horizontal contentContainerClassName="gap-2 pt-2" showsHorizontalScrollIndicator={false}>
          {STATUS_FILTERS.map(({ label, value }) => {
            const active = selectedStatus === value;
            return (
              <TouchableOpacity
                key={label}
                accessibilityRole="button"
                accessibilityLabel={value ? `Status: ${label}` : label}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setSelectedStatus(value);
                  setPageOffset(0);
                }}
                className={`px-3 py-1.5 rounded-full border ${
                  active
                    ? 'bg-indigo-600 border-indigo-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Content List */}
      {isLoading && !isRefetching ? (
        <View className="flex-1 items-center justify-center p-8">
          <ActivityIndicator size="large" color="#6366F1" />
          <Text className="text-slate-400 text-xs font-medium mt-3">Loading transactions...</Text>
        </View>
      ) : isError ? (
        <View className="flex-1 items-center justify-center p-8">
          <Ionicons name="alert-circle" size={44} color="#EF4444" />
          <Text className="text-slate-900 dark:text-white text-base font-bold mt-2 mb-1">
            Failed to load history
          </Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mb-4">
            {(error as any)?.message || 'Could not retrieve transactions. Check your connection.'}
          </Text>
          <TouchableOpacity
            onPress={() => refetch()}
            className="bg-indigo-600 px-4 py-2 rounded-xl"
          >
            <Text className="text-white text-xs font-bold">Retry</Text>
          </TouchableOpacity>
        </View>
      ) : transactions.length === 0 ? (
        <View className="flex-1 items-center justify-center p-8">
          <View className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center mb-3">
            <Ionicons name="receipt-outline" size={30} color="#94A3B8" />
          </View>
          <Text className="text-slate-900 dark:text-white text-base font-bold mb-1">
            No Transactions Found
          </Text>
          <Text className="text-slate-400 text-xs text-center max-w-xs">
            {selectedType || selectedCurrency !== 'ALL' || selectedStatus
              ? 'Try adjusting your filters to see more activity.'
              : 'Add money, exchange currency, or send a transfer to start your activity.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          contentContainerClassName="p-4 pb-20"
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                setPageOffset(0);
                refetch();
              }}
              tintColor="#6366F1"
            />
          }
          renderItem={({ item }) => (
            <TransactionCard
              transaction={item}
              onPress={() => router.push(`/(protected)/transactions/${item.id}` as any)}
            />
          )}
          ListFooterComponent={
            total > pageSize ? (
              <View className="flex-row items-center justify-between py-4 mt-2 border-t border-slate-200 dark:border-slate-800">
                <TouchableOpacity
                  disabled={pageOffset === 0}
                  onPress={handlePrevPage}
                  className={`px-4 py-2 rounded-xl border ${
                    pageOffset === 0
                      ? 'border-slate-200 dark:border-slate-800 opacity-40'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <Text className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Previous
                  </Text>
                </TouchableOpacity>

                <Text className="text-xs font-semibold text-slate-400">
                  {pageOffset + 1}–{Math.min(pageOffset + pageSize, total)} of {total}
                </Text>

                <TouchableOpacity
                  disabled={!hasMore}
                  onPress={handleNextPage}
                  className={`px-4 py-2 rounded-xl border ${
                    !hasMore
                      ? 'border-slate-200 dark:border-slate-800 opacity-40'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <Text className="text-xs font-bold text-slate-700 dark:text-slate-200">Next</Text>
                </TouchableOpacity>
              </View>
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
}
