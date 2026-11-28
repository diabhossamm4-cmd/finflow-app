import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TransactionItem } from '../../types/transaction.types';

interface TransactionCardProps {
  transaction: TransactionItem;
  onPress?: () => void;
}

export function TransactionCard({ transaction, onPress }: TransactionCardProps) {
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

  // Format date cleanly
  let dateStr = '';
  try {
    const d = new Date(transaction.createdAt);
    dateStr = d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    dateStr = transaction.createdAt;
  }

  const sign = isIncoming ? '+' : isExchange ? '' : '-';
  const amountColor = isIncoming
    ? 'text-emerald-600 dark:text-emerald-400'
    : 'text-slate-900 dark:text-white';

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${transaction.type} transaction: ${transaction.formatted} ${transaction.currency}`}
      onPress={onPress}
      activeOpacity={0.7}
      className="flex-row items-center justify-between p-3.5 mb-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
    >
      <View className="flex-row items-center flex-1 mr-3">
        <View className={`w-11 h-11 rounded-xl items-center justify-center mr-3.5 ${iconBg}`}>
          <Ionicons name={iconName} size={22} color={iconColor} />
        </View>
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="text-slate-900 dark:text-white text-sm font-bold tracking-tight"
          >
            {transaction.description || transaction.type}
          </Text>
          <View className="flex-row items-center mt-0.5">
            <Text className="text-slate-400 text-[11px] font-medium mr-2">{dateStr}</Text>
            {transaction.status !== 'COMPLETED' && (
              <View className="bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                <Text className="text-amber-600 dark:text-amber-400 text-[9px] font-black uppercase">
                  {transaction.status}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <View className="items-end">
        <Text className={`text-sm font-extrabold tracking-tight ${amountColor}`}>
          {sign}
          {transaction.formatted} {transaction.currency}
        </Text>
        {transaction.feeCents !== '0' && (
          <Text className="text-slate-400 text-[10px] font-medium mt-0.5">
            Fee: {transaction.formattedFee} {transaction.currency}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}
