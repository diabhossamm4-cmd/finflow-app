import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BeneficiaryDto } from '../../types/beneficiary.types';

interface BeneficiaryCardProps {
  beneficiary: BeneficiaryDto;
  isSelected?: boolean;
  onPress?: (beneficiary: BeneficiaryDto) => void;
}

export const BeneficiaryCard: React.FC<BeneficiaryCardProps> = ({
  beneficiary,
  isSelected = false,
  onPress
}) => {
  const isPeer = beneficiary.type === 'INTERNAL';
  const initial = beneficiary.name.charAt(0).toUpperCase();

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Beneficiary: ${beneficiary.name}, Currency: ${beneficiary.currency}`}
      onPress={() => onPress && onPress(beneficiary)}
      className={`rounded-2xl p-4 mb-3 border flex-row items-center justify-between active:scale-[0.99] transition-all shadow-sm dark:shadow-none ${
        isSelected
          ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-500 shadow-md shadow-indigo-600/15'
          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
      }`}
    >
      <View className="flex-row items-center flex-1 mr-3">
        {/* Avatar */}
        <View
          className={`w-11 h-11 rounded-2xl items-center justify-center mr-3.5 border ${
            isPeer
              ? 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500/30'
              : 'bg-indigo-500/10 dark:bg-indigo-500/20 border-indigo-500/30'
          }`}
        >
          <Text
            className={`text-base font-black ${
              isPeer ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'
            }`}
          >
            {initial}
          </Text>
        </View>

        {/* Details */}
        <View className="flex-1">
          <View className="flex-row items-center">
            <Text
              className="text-slate-900 dark:text-white text-base font-extrabold tracking-tight mr-2"
              numberOfLines={1}
            >
              {beneficiary.name}
            </Text>
            <View
              className={`px-2 py-0.5 rounded-full border ${
                isPeer
                  ? 'bg-emerald-500/10 border-emerald-500/25'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Text
                className={`text-[10px] font-extrabold uppercase tracking-wider ${
                  isPeer ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {isPeer ? 'Peer' : 'Bank'}
              </Text>
            </View>
          </View>

          <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium" numberOfLines={1}>
            {isPeer
              ? beneficiary.accountIdentifier
              : `${beneficiary.bankName || 'Bank Wire'} • ${beneficiary.accountIdentifier}`}
          </Text>
        </View>
      </View>

      {/* Currency Badge */}
      <View className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1 rounded-xl">
        <Text className="text-slate-800 dark:text-slate-200 text-xs font-black">
          {beneficiary.currency}
        </Text>
      </View>
    </TouchableOpacity>
  );
};
