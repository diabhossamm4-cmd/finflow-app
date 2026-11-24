import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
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
    onReview();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {/* Recipient Selector Card */}
      <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2 ml-0.5">
        Recipient
      </Text>

      {selectedBeneficiary ? (
        <View className="mb-4">
          <BeneficiaryCard
            beneficiary={selectedBeneficiary}
            onPress={onSelectBeneficiaryPress}
            isSelected={true}
          />
          <TouchableOpacity onPress={onSelectBeneficiaryPress} className="self-end -mt-1 py-1 px-1">
            <Text className="text-indigo-400 text-xs font-bold">
              Change Recipient
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={onSelectBeneficiaryPress}
          className="bg-slate-900 border border-indigo-500/40 border-dashed rounded-2xl p-5 items-center justify-center mb-5 active:bg-indigo-600/10"
        >
          <Text className="text-indigo-400 text-sm font-bold">
            + Select or Add Recipient
          </Text>
          <Text className="text-slate-400 text-xs mt-1 font-medium">
            Choose a saved bank account or FinFlow peer
          </Text>
        </TouchableOpacity>
      )}

      {/* Amount Input with Available Balance Indicator */}
      <View className="mb-4">
        <View className="flex-row justify-between mb-1.5 px-0.5">
          <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
            Transfer Amount
          </Text>
          <Text className="text-slate-500 text-xs font-medium">
            Available: {availableFormatted}
          </Text>
        </View>

        <Input
          label="Amount"
          placeholder="0.00"
          value={amountInput}
          onChangeText={handleAmountChange}
          keyboardType="decimal-pad"
          className="text-xl font-bold"
        />
      </View>

      {/* Reference Memo Input */}
      <Input
        label="Reference / Memo (Optional)"
        placeholder="e.g. Project invoice or gift"
        value={reference}
        onChangeText={setReference}
        maxLength={100}
      />

      {/* Validation Alert */}
      {validationError && (
        <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4">
          <Text className="text-rose-400 text-xs font-semibold">{validationError}</Text>
        </View>
      )}

      {/* Submit / Review Button */}
      <Button
        title="Review Transfer"
        onPress={handleContinue}
        className="w-full mt-2 mb-6"
      />
    </ScrollView>
  );
};
