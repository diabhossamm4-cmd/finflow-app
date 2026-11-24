import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { KycTier, KycStatus, KycDocumentType } from '../../types/kyc.types';

export interface KycTierCardProps {
  tier: KycTier;
  status: KycStatus;
  documentType?: KycDocumentType | null;
  documentRefMasked?: string | null;
  onOpenVerification?: () => void;
}

export function KycTierCard({
  tier,
  status,
  documentType,
  documentRefMasked,
  onOpenVerification
}: KycTierCardProps) {
  const isVerified = status === 'VERIFIED';

  return (
    <View
      className={`rounded-3xl p-5 border mb-5 shadow-sm dark:shadow-lg ${
        isVerified
          ? 'bg-white dark:bg-slate-900/90 border-emerald-500/30'
          : 'bg-white dark:bg-slate-900/90 border-amber-500/30'
      }`}
    >
      {/* Tier Header & Badge */}
      <View className="flex-row justify-between items-center mb-3">
        <View>
          <Text className="text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            Account Verification
          </Text>
          <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight mt-0.5">
            {isVerified ? 'Tier 2 (Verified)' : 'Tier 1 (Unverified)'}
          </Text>
        </View>

        <View
          className={`px-3 py-1 rounded-full border ${
            isVerified
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-amber-500/10 border-amber-500/30'
          }`}
        >
          <Text
            className={`text-xs font-black uppercase ${
              isVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {isVerified ? '✓ VERIFIED' : '⚠ UNVERIFIED'}
          </Text>
        </View>
      </View>

      {/* Description */}
      <Text className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed mb-4 font-medium">
        {isVerified
          ? 'Your identity has been verified. You have access to expanded daily transfer and exchange limits up to $10,000 USD.'
          : 'Complete simulated government ID verification to increase your daily transaction limits from $1,000 to $10,000 USD.'}
      </Text>

      {/* Verified Document Info or Upgrade Button */}
      {isVerified ? (
        <View className="bg-slate-50 dark:bg-slate-950/80 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex-row justify-between items-center">
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
            Document: <Text className="text-slate-800 dark:text-slate-200 font-bold">{documentType || 'PASSPORT'}</Text>
          </Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
            Ref: <Text className="text-indigo-600 dark:text-indigo-400 font-mono font-bold">{documentRefMasked || '****'}</Text>
          </Text>
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Verify identity to upgrade limits"
          onPress={onOpenVerification}
          className="bg-indigo-600 active:bg-indigo-700 py-3 rounded-xl items-center shadow-md shadow-indigo-600/30"
        >
          <Text className="text-white text-xs font-bold tracking-wide">
            Verify Identity (Upgrade Limits)
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
