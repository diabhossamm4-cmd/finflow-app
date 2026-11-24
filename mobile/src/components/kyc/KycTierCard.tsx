import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
      className={`rounded-3xl p-5 sm:p-6 border mb-5 shadow-sm dark:shadow-none ${
        isVerified
          ? 'bg-white dark:bg-slate-900 border-emerald-500/30'
          : 'bg-white dark:bg-slate-900 border-amber-500/30'
      }`}
    >
      {/* Tier Header & Badge */}
      <View className="flex-row justify-between items-center mb-3">
        <View className="flex-row items-center flex-1 mr-2">
          <View
            className={`w-11 h-11 rounded-2xl items-center justify-center mr-3 border ${
              isVerified
                ? 'bg-emerald-500/10 border-emerald-500/25'
                : 'bg-amber-500/10 border-amber-500/25'
            }`}
          >
            <Ionicons
              name={isVerified ? 'shield-checkmark' : 'shield-outline'}
              size={22}
              color={isVerified ? '#10B981' : '#F59E0B'}
            />
          </View>
          <View>
            <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
              Verification Level
            </Text>
            <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight mt-0.5">
              {isVerified ? 'Tier 2 (Verified)' : 'Tier 1 (Unverified)'}
            </Text>
          </View>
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
            {isVerified ? '✓ Verified' : '⚠ Limited'}
          </Text>
        </View>
      </View>

      {/* Description */}
      <Text className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed mb-4 font-medium">
        {isVerified
          ? 'Your legal identity is verified. You have access to expanded daily transfer and exchange limits up to $10,000 USD.'
          : 'Complete simulated government ID verification to increase your daily transaction limits from $1,000 to $10,000 USD.'}
      </Text>

      {/* Verified Document Info or Upgrade Button */}
      {isVerified ? (
        <View className="bg-slate-50 dark:bg-slate-950/80 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex-row justify-between items-center">
          <View className="flex-row items-center">
            <Ionicons name="document-text-outline" size={16} color="#6366F1" style={{ marginRight: 6 }} />
            <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
              Document: <Text className="text-slate-900 dark:text-slate-100 font-bold">{documentType || 'PASSPORT'}</Text>
            </Text>
          </View>
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
            Ref: <Text className="text-indigo-600 dark:text-indigo-400 font-mono font-bold">{documentRefMasked || '****'}</Text>
          </Text>
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Verify identity to upgrade limits"
          onPress={onOpenVerification}
          className="bg-indigo-600 active:bg-indigo-700 py-3.5 rounded-2xl items-center shadow-md shadow-indigo-600/30 flex-row justify-center"
        >
          <Ionicons name="shield-checkmark" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text className="text-white text-xs font-extrabold tracking-wide">
            Verify Identity (Upgrade to $10,000/day)
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
