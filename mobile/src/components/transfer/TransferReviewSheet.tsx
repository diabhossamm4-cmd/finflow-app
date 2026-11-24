import React from 'react';
import { View, Text, Modal, ScrollView, TouchableOpacity } from 'react-native';
import { Button } from '../common/Button';
import { BeneficiaryDto } from '../../types/beneficiary.types';
import { formatMinorUnits } from '../../utils/money';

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

  const formattedAmount = formatMinorUnits(amountCents, currency);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4">
        <View className="w-full sm:max-w-md bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl p-6 max-h-[85%] shadow-2xl">
          {/* Header */}
          <View className="flex-row justify-between items-center mb-5">
            <Text className="text-white text-xl font-bold tracking-tight">
              Review Transfer
            </Text>
            <TouchableOpacity
              onPress={onCancel}
              className="w-8 h-8 rounded-full bg-slate-800 items-center justify-center active:bg-slate-700"
            >
              <Text className="text-slate-400 text-sm font-bold">✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Amount Banner */}
            <View className="bg-slate-950/80 rounded-2xl p-5 items-center mb-5 border border-slate-800">
              <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-1">
                Total Transfer Amount
              </Text>
              <Text className="text-white text-3xl font-black tracking-tight">
                {formattedAmount}
              </Text>
            </View>

            {/* Transfer Breakdown */}
            <View className="bg-slate-950/80 rounded-2xl p-4 mb-5 border border-slate-800">
              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-400 text-xs font-medium">Recipient Name</Text>
                <Text className="text-white text-xs font-bold">
                  {beneficiary.name}
                </Text>
              </View>

              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-400 text-xs font-medium">Recipient Type</Text>
                <Text className={`text-xs font-bold ${beneficiary.type === 'BANK' ? 'text-indigo-400' : 'text-purple-400'}`}>
                  {beneficiary.type === 'BANK' ? 'Bank Account' : 'Internal Peer'}
                </Text>
              </View>

              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-400 text-xs font-medium">Account / Identifier</Text>
                <Text className="text-slate-300 text-xs font-mono">
                  {beneficiary.accountIdentifier}
                </Text>
              </View>

              {beneficiary.bankName && (
                <View className="flex-row justify-between mb-2.5">
                  <Text className="text-slate-400 text-xs font-medium">Bank Name</Text>
                  <Text className="text-slate-300 text-xs font-medium">{beneficiary.bankName}</Text>
                </View>
              )}

              {reference ? (
                <View className="flex-row justify-between mb-2.5">
                  <Text className="text-slate-400 text-xs font-medium">Reference</Text>
                  <Text className="text-slate-300 text-xs font-medium">{reference}</Text>
                </View>
              ) : null}

              {/* Informative Platform Notice */}
              <View className="border-t border-slate-800/80 pt-2.5 mt-1">
                <Text className="text-slate-500 text-[11px] leading-relaxed font-medium">
                  ℹ️ Applicable platform transfer fees will be debited authoritatively upon execution by the network.
                </Text>
              </View>
            </View>

            {/* Action Buttons */}
            <View className="gap-2.5 mb-6">
              <Button
                title="Authorize with PIN"
                onPress={onConfirm}
                className="w-full bg-emerald-600 active:bg-emerald-700"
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
