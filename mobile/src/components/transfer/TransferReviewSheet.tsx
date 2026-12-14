import React from 'react';
import { View, Text, Modal, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../common/Button';
import { BeneficiaryDto } from '../../types/beneficiary.types';
import { calculateTransferFee, formatMinorUnits } from '../../utils/money';

interface TransferReviewSheetProps {
  visible: boolean;
  beneficiary: BeneficiaryDto | null;
  amountCents: bigint;
  currency: string;
  reference?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const TransferReviewSheet: React.FC<TransferReviewSheetProps> = ({
  visible,
  beneficiary,
  amountCents,
  currency,
  reference,
  onConfirm,
  onCancel
}) => {
  if (!beneficiary) return null;

  const feeCents = calculateTransferFee(amountCents);
  const isBank = beneficiary.type === 'BANK';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4">
        <View className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-[32px] sm:rounded-3xl p-6 max-h-[85%] shadow-2xl">
          {/* Sheet Handle */}
          <View className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-5 sm:hidden" />

          {/* Header */}
          <View className="flex-row justify-between items-center mb-5">
            <View>
              <Text className="text-slate-900 dark:text-white text-xl font-black tracking-tight">
                Review Transfer
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
                Verify transaction details before PIN authorization
              </Text>
            </View>
            <TouchableOpacity
              onPress={onCancel}
              accessibilityRole="button"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center active:opacity-60"
            >
              <Ionicons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Amount Banner */}
            <View className="bg-slate-50 dark:bg-slate-950/80 rounded-2xl p-5 items-center mb-5 border border-slate-200 dark:border-slate-800">
              <Text className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">
                Total Debit
              </Text>
              <Text className="text-slate-900 dark:text-white text-3xl font-black tracking-tight">
                {formatMinorUnits(amountCents + feeCents, currency)}
              </Text>
            </View>

            {/* Transfer Breakdown */}
            <View className="bg-slate-50 dark:bg-slate-950/80 rounded-2xl p-4 mb-5 border border-slate-200 dark:border-slate-800">
              <View className="flex-row justify-between mb-3">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Recipient Gets</Text>
                <Text className="text-slate-900 dark:text-white text-xs font-bold">
                  {formatMinorUnits(amountCents, currency)}
                </Text>
              </View>

              <View className="flex-row justify-between mb-3">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Platform Fee</Text>
                <Text className="text-slate-900 dark:text-white text-xs font-bold">
                  {formatMinorUnits(feeCents, currency)}
                </Text>
              </View>

              <View className="flex-row justify-between mb-3">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Recipient Name</Text>
                <Text className="text-slate-900 dark:text-white text-xs font-bold">
                  {beneficiary.name}
                </Text>
              </View>

              <View className="flex-row justify-between mb-3">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Recipient Type</Text>
                <View className="flex-row items-center">
                  <View className={`w-1.5 h-1.5 rounded-full mr-1.5 ${isBank ? 'bg-indigo-500' : 'bg-emerald-500'}`} />
                  <Text className={`text-xs font-bold ${isBank ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {isBank ? 'Bank Account' : 'Internal Peer'}
                  </Text>
                </View>
              </View>

              <View className="flex-row justify-between mb-3">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Account Identifier</Text>
                <Text className="text-slate-800 dark:text-slate-200 text-xs font-mono">
                  {beneficiary.accountIdentifier}
                </Text>
              </View>

              {beneficiary.bankName && (
                <View className="flex-row justify-between mb-3">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Bank Name</Text>
                  <Text className="text-slate-800 dark:text-slate-200 text-xs font-semibold">{beneficiary.bankName}</Text>
                </View>
              )}

              {reference ? (
                <View className="flex-row justify-between mb-3">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Payment Note</Text>
                  <Text className="text-slate-800 dark:text-slate-200 text-xs font-medium">{reference}</Text>
                </View>
              ) : null}

            </View>

            {/* Action Buttons */}
            <View className="gap-2.5 mb-6">
              <Button
                title="Authorize with PIN"
                onPress={onConfirm}
                className="w-full bg-emerald-600 active:bg-emerald-700 shadow-md shadow-emerald-600/30"
              />
              <Button
                title="Cancel"
                variant="secondary"
                onPress={onCancel}
                className="w-full"
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
