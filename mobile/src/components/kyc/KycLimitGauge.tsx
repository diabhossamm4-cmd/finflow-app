import React from 'react';
import { View, Text } from 'react-native';

export interface KycLimitGaugeProps {
  label: string;
  usageCents: string;
  limitCents: string;
  formattedUsage: string;
  formattedLimit: string;
  formattedRemaining: string;
  currency: string;
}

export function KycLimitGauge({
  label,
  usageCents,
  limitCents,
  formattedUsage,
  formattedLimit,
  formattedRemaining,
  currency
}: KycLimitGaugeProps) {
  let percentInt = 0;
  let progressWidth = 0;

  try {
    const usage = BigInt(usageCents || '0');
    const limit = BigInt(limitCents || '0');

    if (limit > 0n) {
      percentInt = Number((usage * 100n) / limit);
      progressWidth = Math.max(0, Math.min(100, percentInt));
    }
  } catch {
    percentInt = 0;
    progressWidth = 0;
  }

  const isNearLimit = percentInt >= 80 && percentInt < 100;
  const isAtOrExceeded = percentInt >= 100;

  const barColor = isAtOrExceeded ? 'bg-rose-500' : isNearLimit ? 'bg-amber-500' : 'bg-emerald-500';
  const textColor = isAtOrExceeded ? 'text-rose-600 dark:text-rose-400' : isNearLimit ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400';
  const badgeBg = isAtOrExceeded ? 'bg-rose-500/10 border-rose-500/25' : isNearLimit ? 'bg-amber-500/10 border-amber-500/25' : 'bg-emerald-500/10 border-emerald-500/25';

  return (
    <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4.5 mb-3.5 shadow-sm dark:shadow-none">
      {/* Header: Label and Percentage Pill */}
      <View className="flex-row justify-between items-center mb-2.5">
        <Text className="text-slate-800 dark:text-slate-200 text-xs font-bold">{label}</Text>
        <View className={`px-2 py-0.5 rounded-full border ${badgeBg}`}>
          <Text className={`${textColor} text-[10px] font-black uppercase tracking-wider`}>
            {percentInt}% used
          </Text>
        </View>
      </View>

      {/* Progress Track */}
      <View className="h-2.5 bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden mb-3">
        <View
          style={{ width: `${progressWidth}%` }}
          className={`h-full ${barColor} rounded-full`}
        />
      </View>

      {/* Details Row */}
      <View className="flex-row justify-between items-center pt-1 border-t border-slate-100 dark:border-slate-800/80">
        <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
          Used: <Text className="text-slate-800 dark:text-slate-200 font-bold">{formattedUsage}</Text> / {formattedLimit}
        </Text>
        <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
          Remaining:{' '}
          <Text className={`font-black ${isAtOrExceeded ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
            {formattedRemaining}
          </Text>
        </Text>
      </View>
    </View>
  );
}
