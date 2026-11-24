import React from 'react';
import { View, Text, Modal, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../common/Button';
import { TransferDto } from '../../types/transfer.types';
import { formatMinorUnits } from '../../utils/money';

interface TransferReceiptModalProps {
  visible: boolean;
  transfer: TransferDto | null;
  onDone: () => void;
}

export const TransferReceiptModal: React.FC<TransferReceiptModalProps> = ({
  visible,
  transfer,
  onDone
}) => {
  if (!transfer) return null;

  const currency = transfer.currency || transfer.sourceCurrency;
  const formattedAmount = formatMinorUnits(transfer.amountCents, currency);
  const formattedFee = formatMinorUnits(transfer.feeCents, currency);

  const amountBig = BigInt(transfer.amountCents || '0');
  const feeBig = BigInt(transfer.feeCents || '0');
  const totalDebited = formatMinorUnits(amountBig + feeBig, currency);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onDone}>
      <View className="flex-1 bg-black/80 justify-center items-center p-5">
        <View className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl">
          {/* Success Check Icon */}
          <View className="w-16 h-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center self-center mb-4 shadow-sm">
            <Ionicons name="checkmark-circle" size={38} color="#10B981" />
          </View>

          <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight text-center mb-1">
            Transfer Completed!
          </Text>

          <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mb-5 font-medium">
            Your transfer was executed and settled authoritatively.
          </Text>

          {/* Transaction Metadata Details */}
          <ScrollView className="max-h-72 mb-5" showsVerticalScrollIndicator={false}>
            <View className="bg-slate-50 dark:bg-slate-950/80 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Recipient</Text>
                <Text className="text-slate-900 dark:text-white text-xs font-bold">
                  {transfer.beneficiaryName}
                </Text>
              </View>

              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Amount Sent</Text>
                <Text className="text-emerald-600 dark:text-emerald-400 text-xs font-black">
                  {formattedAmount}
                </Text>
              </View>

              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Platform Fee</Text>
                <Text className="text-slate-500 text-xs">{formattedFee}</Text>
              </View>

              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Total Debited</Text>
                <Text className="text-slate-900 dark:text-white text-xs font-extrabold">
                  {totalDebited}
                </Text>
              </View>

              <View className="flex-row justify-between mb-2.5">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Status</Text>
                <View className="bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                  <Text className="text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold uppercase">
                    {transfer.status}
                  </Text>
                </View>
              </View>

              {transfer.reference ? (
                <View className="flex-row justify-between mb-2.5">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Reference</Text>
                  <Text className="text-slate-700 dark:text-slate-300 text-xs font-medium">{transfer.reference}</Text>
                </View>
              ) : null}

              <View className="flex-row justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Transaction ID</Text>
                <Text className="text-slate-500 text-[11px] font-mono" numberOfLines={1}>
                  {transfer.id.slice(0, 16)}...
                </Text>
              </View>
            </View>
          </ScrollView>

          <Button title="Done" onPress={onDone} className="w-full" />
        </View>
      </View>
    </Modal>
  );
};
