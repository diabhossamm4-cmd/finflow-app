import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { useTransferStore } from '../../stores/transfer-store';
import { useBeneficiariesQuery } from '../../hooks/use-beneficiaries';
import { useWalletQuery } from '../../hooks/use-wallet';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { BeneficiaryCard } from '../beneficiary/BeneficiaryCard';
import { parseMinorUnits, formatMinorUnits } from '../../utils/money';
import { BeneficiaryDto } from '../../types/beneficiary.types';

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

  // Find available balance for selected currency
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
      // Store raw text for editing, but 0n for cents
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

    // Ensure idempotency key is active for this transfer
    acquireIdempotencyKey();
    onReview();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {/* Recipient Selector Card */}
      <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '600', marginBottom: 8 }}>
        RECIPIENT
      </Text>

      {selectedBeneficiary ? (
        <View style={{ marginBottom: 16 }}>
          <BeneficiaryCard
            beneficiary={selectedBeneficiary}
            onPress={onSelectBeneficiaryPress}
            isSelected={true}
          />
          <TouchableOpacity onPress={onSelectBeneficiaryPress} style={{ alignSelf: 'flex-end', marginTop: -4 }}>
            <Text style={{ color: '#3B82F6', fontSize: 13, fontWeight: '600' }}>
              Change Recipient
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={onSelectBeneficiaryPress}
          style={{
            backgroundColor: '#1E293B',
            borderWidth: 1,
            borderColor: '#3B82F6',
            borderStyle: 'dashed',
            borderRadius: 14,
            padding: 20,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 20
          }}
        >
          <Text style={{ color: '#60A5FA', fontSize: 15, fontWeight: '700' }}>
            + Select or Add Recipient
          </Text>
          <Text style={{ color: '#94A3B8', fontSize: 12, marginTop: 4 }}>
            Choose a saved bank account or FinFlow peer
          </Text>
        </TouchableOpacity>
      )}

      {/* Amount Input with Available Balance Indicator */}
      <View style={{ marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
          <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '600' }}>
            TRANSFER AMOUNT
          </Text>
          <Text style={{ color: '#64748B', fontSize: 12 }}>
            Available: {availableFormatted}
          </Text>
        </View>

        <Input
          label="Amount"
          placeholder="0.00"
          value={amountInput}
          onChangeText={handleAmountChange}
          keyboardType="decimal-pad"
          style={{ fontSize: 20, fontWeight: '700' }}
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
        <View
          style={{
            backgroundColor: '#EF444420',
            borderWidth: 1,
            borderColor: '#EF4444',
            borderRadius: 10,
            padding: 12,
            marginBottom: 16
          }}
        >
          <Text style={{ color: '#FCA5A5', fontSize: 13 }}>{validationError}</Text>
        </View>
      )}

      {/* Submit / Review Button */}
      <Button
        title="Review Transfer"
        onPress={handleContinue}
        style={{ width: '100%', marginTop: 8, marginBottom: 24 }}
      />
    </ScrollView>
  );
};
