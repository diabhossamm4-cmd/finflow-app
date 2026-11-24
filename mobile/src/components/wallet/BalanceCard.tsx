import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { formatMinorUnits } from '../../utils/money';

interface BalanceCardProps {
  currency: string;
  amountCents: string;
  formatted?: string;
  isPrimary?: boolean;
  onAddMoney?: () => void;
}

const CURRENCY_META: Record<string, { symbol: string; name: string; badgeBg: string; textCol: string }> = {
  USD: { symbol: '$', name: 'US Dollar', badgeBg: 'bg-emerald-500/10 border-emerald-500/30', textCol: 'text-emerald-400' },
  EUR: { symbol: '€', name: 'Euro', badgeBg: 'bg-indigo-500/10 border-indigo-500/30', textCol: 'text-indigo-400' },
  GBP: { symbol: '£', name: 'British Pound', badgeBg: 'bg-purple-500/10 border-purple-500/30', textCol: 'text-purple-400' },
  EGP: { symbol: 'E£', name: 'Egyptian Pound', badgeBg: 'bg-amber-500/10 border-amber-500/30', textCol: 'text-amber-400' }
};

export const BalanceCard: React.FC<BalanceCardProps> = ({
  currency,
  amountCents,
  isPrimary = false,
  onAddMoney
}) => {
  const meta = CURRENCY_META[currency.toUpperCase()] || {
    symbol: currency,
    name: currency,
    badgeBg: 'bg-slate-700/20 border-slate-700',
    textCol: 'text-slate-300'
  };

  const displayBalance = formatMinorUnits(amountCents);

  if (isPrimary) {
    return (
      <View
        accessibilityRole="summary"
        accessibilityLabel={`Primary Balance: ${displayBalance} ${currency}`}
        className="w-full bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 mb-6 shadow-sm dark:shadow-xl relative overflow-hidden"
      >
        {/* Subtle decorative glow */}
        <View className="absolute -right-8 -top-8 w-36 h-36 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

        <View className="flex-row justify-between items-center mb-5">
          <View className="flex-row items-center">
            <View className={`w-11 h-11 rounded-2xl items-center justify-center mr-3 border ${meta.badgeBg}`}>
              <Text className={`text-xl font-black ${meta.textCol}`}>
                {meta.symbol}
              </Text>
            </View>
            <View>
              <Text className="text-slate-900 dark:text-white text-base font-bold tracking-tight">
                {meta.name}
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
                Primary Account • {currency}
              </Text>
            </View>
          </View>

          <View className="bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 rounded-full">
            <Text className="text-emerald-600 dark:text-emerald-400 text-[11px] font-extrabold tracking-wider uppercase">
              Active
            </Text>
          </View>
        </View>

        <Text className="text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-1">
          Available Balance
        </Text>
        <Text className="text-slate-900 dark:text-white text-3xl sm:text-4xl font-black tracking-tight mb-5">
          {meta.symbol} {displayBalance}
        </Text>

        {onAddMoney && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Add money to ${currency} wallet`}
            onPress={onAddMoney}
            className="w-full bg-indigo-600 active:bg-indigo-700 py-3.5 rounded-xl items-center justify-center shadow-md shadow-indigo-600/30"
          >
            <Text className="text-white text-sm font-bold tracking-wide">
              + Add Money
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // Multi-Currency grid/list item
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`${meta.name} Balance: ${displayBalance} ${currency}`}
      className="w-full bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 mb-3 flex-row justify-between items-center shadow-sm dark:shadow-none"
    >
      <View className="flex-row items-center">
        <View className={`w-10 h-10 rounded-xl items-center justify-center mr-3.5 border ${meta.badgeBg}`}>
          <Text className={`text-lg font-bold ${meta.textCol}`}>
            {meta.symbol}
          </Text>
        </View>
        <View>
          <Text className="text-slate-900 dark:text-white text-base font-bold tracking-tight">
            {currency}
          </Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
            {meta.name}
          </Text>
        </View>
      </View>

      <View className="items-end">
        <Text className="text-slate-900 dark:text-white text-base sm:text-lg font-black tracking-tight">
          {displayBalance}
        </Text>
        {onAddMoney && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Deposit ${currency}`}
            onPress={onAddMoney}
            className="mt-1 py-0.5 px-2 active:opacity-75"
          >
            <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">
              + Deposit
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};
