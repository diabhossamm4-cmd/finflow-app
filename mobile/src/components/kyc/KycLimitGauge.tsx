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
  const textColor = isAtOrExceeded ? 'text-rose-400' : isNearLimit ? 'text-amber-400' : 'text-emerald-400';

  return (
    <View className="bg-white dark:bg-slate-900/90 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-3 shadow-sm dark:shadow-none">
      {/* Header: Label and Percentage */}
      <View className="flex-row justify-between items-center mb-2">
        <Text className="text-slate-800 dark:text-slate-200 text-xs font-bold">{label}</Text>
        <Text className={`${textColor} text-xs font-black`}>
          {percentInt}% used
        </Text>
      </View>

      {/* Progress Track */}
      <View className="h-2 bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden mb-2.5">
        <View
          style={{ width: `${progressWidth}%` }}
          className={`h-full ${barColor} rounded-full`}
        />
      </View>

      {/* Details Row */}
      <View className="flex-row justify-between items-center">
        <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-medium">
          Used: <Text className="text-slate-800 dark:text-slate-200 font-semibold">{formattedUsage}</Text> / {formattedLimit}
        </Text>
        <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-medium">
          Remaining:{' '}
          <Text className={`font-bold ${isAtOrExceeded ? 'text-rose-500 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
            {formattedRemaining}
          </Text>
        </Text>
      </View>
    </View>
  );
}
