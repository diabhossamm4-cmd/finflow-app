import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMinorUnits } from '../../utils/money';

interface BalanceCardProps {
  currency: string;
  amountCents: string;
  formatted?: string;
  isPrimary?: boolean;
  onAddMoney?: () => void;
}

const CURRENCY_META: Record<string, { symbol: string; name: string; icon: keyof typeof Ionicons.glyphMap; color: string; badgeBg: string }> = {
  USD: { symbol: '$', name: 'US Dollar', icon: 'logo-usd', color: '#10B981', badgeBg: 'bg-emerald-500/10 border-emerald-500/20' },
  EUR: { symbol: '€', name: 'Euro', icon: 'logo-euro', color: '#6366F1', badgeBg: 'bg-indigo-500/10 border-indigo-500/20' },
  GBP: { symbol: '£', name: 'British Pound', icon: 'cash-outline', color: '#8B5CF6', badgeBg: 'bg-purple-500/10 border-purple-500/20' },
  EGP: { symbol: 'E£', name: 'Egyptian Pound', icon: 'card-outline', color: '#F59E0B', badgeBg: 'bg-amber-500/10 border-amber-500/20' }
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
    icon: 'wallet-outline',
    color: '#6366F1',
    badgeBg: 'bg-slate-700/20 border-slate-700'
  };

  const displayBalance = formatMinorUnits(amountCents);

  if (isPrimary) {
    return (
      <View
        accessibilityRole="summary"
        accessibilityLabel={`Primary Balance: ${displayBalance} ${currency}`}
        className="w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 mb-6 shadow-xl relative overflow-hidden"
      >
        {/* Decorative Luxury Glow Orbs */}
        <View className="absolute -right-12 -top-12 w-48 h-48 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />
        <View className="absolute -left-12 -bottom-12 w-44 h-44 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Card Header */}
        <View className="flex-row justify-between items-center mb-6">
          <View className="flex-row items-center">
            <View className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 items-center justify-center mr-3 shadow-inner">
              <Text className="text-xl font-black text-indigo-400">
                {meta.symbol}
              </Text>
            </View>
            <View>
              <Text className="text-white text-base font-extrabold tracking-tight">
                {meta.name}
              </Text>
              <View className="flex-row items-center mt-0.5">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5" />
                <Text className="text-slate-400 text-xs font-semibold">
                  Primary Ledger Account • {currency}
                </Text>
              </View>
            </View>
          </View>

          {/* Contactless / Card Emblem */}
          <View className="flex-row items-center bg-white/10 px-3 py-1 rounded-full border border-white/15">
            <Ionicons name="wifi" size={14} color="#A5B4FC" style={{ transform: [{ rotate: '90deg' }], marginRight: 4 }} />
            <Text className="text-indigo-200 text-[11px] font-extrabold uppercase tracking-widest">
              Live
            </Text>
          </View>
        </View>

        {/* Balance Display */}
        <View className="mb-6">
          <Text className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">
            Total Available Balance
          </Text>
          <View className="flex-row items-baseline">
            <Text className="text-slate-400 text-2xl font-bold mr-2">
              {meta.symbol}
            </Text>
            <Text className="text-white text-4xl sm:text-5xl font-black tracking-tight">
              {displayBalance}
            </Text>
          </View>
        </View>

        {/* Card Footer / Add Money Quick Action */}
        {onAddMoney && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Add money to ${currency} wallet`}
            onPress={onAddMoney}
            className="w-full bg-indigo-600 active:bg-indigo-700 py-3.5 px-4 rounded-2xl flex-row items-center justify-center shadow-lg shadow-indigo-600/30"
          >
            <Ionicons name="add-circle" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text className="text-white text-sm font-black tracking-wide">
              Deposit Funds
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // Multi-Currency Portfolio Item
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`${meta.name} Balance: ${displayBalance} ${currency}`}
      className="w-full bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 rounded-2xl p-4 sm:p-4.5 mb-3 flex-row justify-between items-center shadow-sm dark:shadow-none"
    >
      <View className="flex-row items-center flex-1 mr-3">
        <View className={`w-11 h-11 rounded-2xl items-center justify-center mr-3.5 border ${meta.badgeBg}`}>
          <Text className="text-lg font-black" style={{ color: meta.color }}>
            {meta.symbol}
          </Text>
        </View>
        <View className="flex-1">
          <View className="flex-row items-center">
            <Text className="text-slate-900 dark:text-white text-base font-extrabold tracking-tight mr-1.5">
              {currency}
            </Text>
            <Text className="text-slate-400 dark:text-slate-500 text-xs font-semibold">
              • {meta.name}
            </Text>
          </View>
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium mt-0.5">
            Instant Ledger Wallet
          </Text>
        </View>
      </View>

      <View className="items-end">
        <Text className="text-slate-900 dark:text-white text-base sm:text-lg font-black tracking-tight">
          {meta.symbol} {displayBalance}
        </Text>
        {onAddMoney && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Deposit ${currency}`}
            onPress={onAddMoney}
            className="mt-1 py-0.5 px-2 active:opacity-60"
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
