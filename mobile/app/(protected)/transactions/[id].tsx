import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTransactionDetailQuery } from '../../../src/hooks/use-transactions';
import { Button } from '../../../src/components/common/Button';

export default function TransactionDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { data: transaction, isLoading, isError, error, refetch } = useTransactionDetailQuery(
    id || ''
  );

  if (isLoading) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950 items-center justify-center p-6">
        <ActivityIndicator size="large" color="#6366F1" />
        <Text className="text-slate-500 text-xs font-semibold mt-3">
          Loading transaction details...
        </Text>
      </SafeAreaView>
    );
  }

  if (isError || !transaction) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950 p-6 items-center justify-center">
        <View className="w-16 h-16 rounded-3xl bg-rose-500/10 dark:bg-rose-500/20 items-center justify-center mb-4">
          <Ionicons name="alert-circle-outline" size={32} color="#F43F5E" />
        </View>
        <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight mb-2 text-center">
          Transaction Not Found
        </Text>
        <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mb-6 max-w-xs">
          {(error as any)?.message || 'This transaction does not exist or you do not have permission to view it.'}
        </Text>
        <View className="flex-row gap-3">
          <Button title="Go Back" variant="outline" onPress={() => router.back()} />
          <Button title="Retry" variant="primary" onPress={() => refetch()} />
        </View>
      </SafeAreaView>
    );
  }

  const isIncoming = transaction.direction === 'INCOMING';
  const isExchange = transaction.type === 'EXCHANGE';
  const isDeposit = transaction.type === 'DEPOSIT';

  let iconName: any = 'paper-plane';
  let iconBg = 'bg-slate-500/10 dark:bg-slate-500/20';
  let iconColor = '#64748B';

  if (isDeposit) {
    iconName = 'arrow-down-circle';
    iconBg = 'bg-emerald-500/10 dark:bg-emerald-500/20';
    iconColor = '#10B981';
  } else if (isExchange) {
    iconName = 'swap-horizontal';
    iconBg = 'bg-cyan-500/10 dark:bg-cyan-500/20';
    iconColor = '#06B6D4';
  } else if (isIncoming) {
    iconName = 'arrow-down-left';
    iconBg = 'bg-emerald-500/10 dark:bg-emerald-500/20';
    iconColor = '#10B981';
  } else {
    iconName = 'arrow-up-right';
    iconBg = 'bg-indigo-500/10 dark:bg-indigo-500/20';
    iconColor = '#6366F1';
  }

  const sign = isIncoming ? '+' : isExchange ? '' : '-';
  const amountColor = isIncoming
    ? 'text-emerald-600 dark:text-emerald-400'
    : 'text-slate-900 dark:text-white';

  let dateFormatted = transaction.createdAt;
  try {
    const d = new Date(transaction.createdAt);
    dateFormatted = d.toLocaleDateString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    dateFormatted = transaction.createdAt;
  }

  const meta = transaction.metadata || {};

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      {/* Top Bar */}
      <View className="px-4 py-3 flex-row items-center border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 items-center justify-center mr-3"
        >
          <Ionicons name="arrow-back" size={20} color="#6366F1" />
        </TouchableOpacity>
        <Text className="text-slate-900 dark:text-white text-base font-black tracking-tight">
          Transaction Details
        </Text>
      </View>

      <ScrollView contentContainerClassName="p-5 pb-16 max-w-xl mx-auto w-full">
        {/* Hero Card */}
        <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 items-center mb-5 shadow-sm">
          <View className={`w-16 h-16 rounded-2xl items-center justify-center mb-4 ${iconBg}`}>
            <Ionicons name={iconName} size={32} color={iconColor} />
          </View>

          <Text className={`text-3xl font-black tracking-tight mb-1 ${amountColor}`}>
            {sign}
            {transaction.formatted} {transaction.currency}
          </Text>

          <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold mb-3">
            {transaction.description || transaction.type}
          </Text>

          <View className="flex-row items-center bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
            <View className="w-2 h-2 rounded-full bg-emerald-500 mr-2" />
            <Text className="text-emerald-600 dark:text-emerald-400 text-xs font-black tracking-wider uppercase">
              {transaction.status}
            </Text>
          </View>
        </View>

        {/* Breakdown Card */}
        <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 mb-5 shadow-sm">
          <Text className="text-slate-400 text-[11px] font-bold uppercase tracking-wider mb-4">
            Payment Summary
          </Text>

          {/* Amount */}
          <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
            <Text className="text-slate-500 text-xs font-medium">Amount</Text>
            <Text className="text-slate-900 dark:text-white text-xs font-bold">
              {transaction.formatted} {transaction.currency}
            </Text>
          </View>

          {/* Fee */}
          <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
            <Text className="text-slate-500 text-xs font-medium">Platform Fee</Text>
            <Text className="text-slate-900 dark:text-white text-xs font-bold">
              {transaction.feeCents === '0'
                ? 'Free'
                : `${transaction.formattedFee} ${transaction.currency}`}
            </Text>
          </View>

          {/* Type & Direction */}
          <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
            <Text className="text-slate-500 text-xs font-medium">Operation Type</Text>
            <Text className="text-slate-900 dark:text-white text-xs font-bold">
              {transaction.type} ({transaction.direction})
            </Text>
          </View>

          {/* Date */}
          <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
            <Text className="text-slate-500 text-xs font-medium">Date & Time</Text>
            <Text className="text-slate-900 dark:text-white text-xs font-bold text-right flex-1 ml-4">
              {dateFormatted}
            </Text>
          </View>

          {/* Reference */}
          {transaction.reference && (
            <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
              <Text className="text-slate-500 text-xs font-medium">Reference</Text>
              <Text className="text-slate-900 dark:text-white text-xs font-bold text-right flex-1 ml-4">
                {transaction.reference}
              </Text>
            </View>
          )}

          {/* Type-Specific Metadata */}
          {isExchange && (
            <>
              {meta.toCurrency && (
                <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
                  <Text className="text-slate-500 text-xs font-medium">Converted To</Text>
                  <Text className="text-slate-900 dark:text-white text-xs font-bold">
                    {meta.toCurrency}
                  </Text>
                </View>
              )}
              {meta.exchangeRate && (
                <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
                  <Text className="text-slate-500 text-xs font-medium">Exchange Rate</Text>
                  <Text className="text-slate-900 dark:text-white text-xs font-bold">
                    1 {meta.fromCurrency} = {meta.exchangeRate} {meta.toCurrency}
                  </Text>
                </View>
              )}
            </>
          )}

          {meta.counterpartyName && (
            <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
              <Text className="text-slate-500 text-xs font-medium">
                {isIncoming ? 'Sender' : 'Recipient'}
              </Text>
              <Text className="text-slate-900 dark:text-white text-xs font-bold">
                {meta.counterpartyName}
              </Text>
            </View>
          )}

          {meta.counterpartyIdentifier && (
            <View className="flex-row justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60">
              <Text className="text-slate-500 text-xs font-medium">Account / Details</Text>
              <Text className="text-slate-900 dark:text-white text-xs font-bold">
                {meta.counterpartyIdentifier}
              </Text>
            </View>
          )}

          {/* Transaction ID */}
          <View className="flex-row justify-between pt-2.5">
            <Text className="text-slate-500 text-xs font-medium">Transaction ID</Text>
            <Text className="text-slate-400 text-[11px] font-mono text-right flex-1 ml-4" numberOfLines={1}>
              {transaction.id}
            </Text>
          </View>
        </View>

        {/* Security Reassurance Pill */}
        <View className="flex-row items-center justify-center p-3.5 bg-indigo-500/5 dark:bg-indigo-500/10 border border-indigo-500/15 rounded-2xl">
          <Ionicons name="shield-checkmark" size={16} color="#6366F1" />
          <Text className="text-indigo-600 dark:text-indigo-400 text-[11px] font-bold ml-2">
            Verified by Double-Entry Ledger Core
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
