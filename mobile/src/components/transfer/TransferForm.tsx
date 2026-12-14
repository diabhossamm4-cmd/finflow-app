import React, { useState } from 'react';
import { Keyboard, View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTransferStore } from '../../stores/transfer-store';
import { useBeneficiariesQuery } from '../../hooks/use-beneficiaries';
import { useWalletQuery } from '../../hooks/use-wallet';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { BeneficiaryCard } from '../beneficiary/BeneficiaryCard';
import { parseMinorUnits, formatMinorUnits } from '../../utils/money';

interface TransferFormProps {
  onReview: () => void;
  onSelectBeneficiaryPress: () => void;
}

export const TransferForm: React.FC<TransferFormProps> = ({
  onReview,
  onSelectBeneficiaryPress
}) => {
  const {
    selectedBeneficiaryId,
    currency,
    amountInput,
    reference,
    setAmount,
    setReference,
    acquireIdempotencyKey
  } = useTransferStore();

  const [validationError, setValidationError] = useState<string | null>(null);

  const { data: beneficiaries = [] } = useBeneficiariesQuery();
  const { data: walletData } = useWalletQuery();

  const selectedBeneficiary = beneficiaries.find((b) => b.id === selectedBeneficiaryId) || null;

  const balanceRow = walletData?.balances?.find(
    (b) => b.currency.toUpperCase() === currency.toUpperCase()
  );
  const availableBalanceCents = balanceRow ? BigInt(balanceRow.amountCents) : 0n;
  const availableFormatted = formatMinorUnits(availableBalanceCents, currency);

  const handleAmountChange = (text: string) => {
    setValidationError(null);
    try {
      if (!text || text.trim() === '') {
        setAmount('', 0n);
        return;
      }
      const parsedCents = parseMinorUnits(text);
      setAmount(text, parsedCents);
    } catch {
      setAmount(text, 0n);
    }
  };

  const handleUseMax = () => {
    if (balanceRow) {
      const maxFormatted = formatMinorUnits(availableBalanceCents).replace(/[^0-9.]/g, '');
      setAmount(maxFormatted, availableBalanceCents);
      setValidationError(null);
    }
  };

  const handleContinue = () => {
    setValidationError(null);

    if (!selectedBeneficiary) {
      setValidationError('Please select a recipient');
      return;
    }

    if (!amountInput || amountInput.trim() === '') {
      setValidationError('Please enter a transfer amount');
      return;
    }

    let parsedCents = 0n;
    try {
      parsedCents = parseMinorUnits(amountInput);
    } catch {
      setValidationError('Invalid amount format');
      return;
    }

    if (parsedCents <= 0n) {
      setValidationError('Transfer amount must be strictly greater than 0');
      return;
    }

    if (parsedCents > availableBalanceCents) {
      setValidationError(`Insufficient balance. You have ${availableFormatted} available.`);
      return;
    }

    if (reference && reference.trim().length > 100) {
      setValidationError('Reference note must not exceed 100 characters');
      return;
    }

    acquireIdempotencyKey();
    Keyboard.dismiss();
    onReview();
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      className="flex-1"
    >
      {/* Recipient Selector Card */}
      <View className="mb-5">
        <View className="flex-row justify-between items-center mb-2 px-1">
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
            Transfer Recipient
          </Text>
          {selectedBeneficiary && (
            <TouchableOpacity onPress={onSelectBeneficiaryPress} className="py-0.5 px-1 active:opacity-60">
              <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                Change Recipient →
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {selectedBeneficiary ? (
          <BeneficiaryCard
            beneficiary={selectedBeneficiary}
            onPress={onSelectBeneficiaryPress}
            isSelected={true}
          />
        ) : (
          <TouchableOpacity
            onPress={onSelectBeneficiaryPress}
            accessibilityRole="button"
            accessibilityLabel="Select or add recipient"
            className="bg-white dark:bg-slate-900 border-2 border-dashed border-indigo-500/30 dark:border-indigo-500/40 rounded-2xl p-6 items-center justify-center active:bg-indigo-50/50 dark:active:bg-indigo-600/10 shadow-sm dark:shadow-none"
          >
            <View className="w-12 h-12 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/20 items-center justify-center mb-2.5">
              <Ionicons name="person-add" size={20} color="#6366F1" />
            </View>
            <Text className="text-indigo-600 dark:text-indigo-400 text-sm font-extrabold tracking-tight">
              Select or Add Recipient
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-1 font-medium text-center">
              Choose a saved bank account or FinFlow peer
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Amount Input with Available Balance Indicator */}
      <View className="mb-5">
        <View className="flex-row justify-between items-center mb-1.5 px-1">
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
            Transfer Amount ({currency})
          </Text>
          <TouchableOpacity
            onPress={handleUseMax}
            className="flex-row items-center py-0.5 px-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-500/20 active:opacity-60"
          >
            <Text className="text-indigo-600 dark:text-indigo-400 text-[11px] font-bold">
              Max: {availableFormatted}
            </Text>
          </TouchableOpacity>
        </View>

        <Input
          label="Amount"
          placeholder="0.00"
          value={amountInput}
          onChangeText={handleAmountChange}
          keyboardType="decimal-pad"
          className="text-2xl font-black text-slate-900 dark:text-white"
        />
      </View>

      {/* Reference Memo Input */}
      <Input
        label="Reference / Payment Memo (Optional)"
        placeholder="e.g. Invoice #2049 or Freelance Work"
        value={reference}
        onChangeText={setReference}
        maxLength={100}
      />

      {/* Validation Alert */}
      {validationError && (
        <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-5 flex-row items-center">
          <Ionicons name="alert-circle" size={16} color="#F43F5E" style={{ marginRight: 8 }} />
          <Text className="text-rose-600 dark:text-rose-400 text-xs font-bold flex-1">
            {validationError}
          </Text>
        </View>
      )}

      {/* Submit / Review Button */}
      <Button
        title="Review Transfer Details"
        onPress={handleContinue}
        className="w-full mt-2 mb-8 shadow-md shadow-indigo-600/30"
      />
    </ScrollView>
  );
};
