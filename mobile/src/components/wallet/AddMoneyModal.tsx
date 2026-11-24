import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { useDepositMutation } from '../../hooks/use-wallet';
import { idempotencyManager } from '../../utils/idempotency';
import { validateDepositInput } from '../../utils/validation';
import { formatMinorUnits } from '../../utils/money';
import { DepositResponseDto } from '../../types/wallet.types';
import { FinancialRecoveryStorage } from '../../services/storage/financial-recovery-storage';

interface AddMoneyModalProps {
  visible: boolean;
  onClose: () => void;
  initialCurrency?: string;
}

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP'];
const QUICK_AMOUNTS = ['25', '50', '100', '250', '500'];

export const AddMoneyModal: React.FC<AddMoneyModalProps> = ({
  visible,
  onClose,
  initialCurrency = 'USD'
}) => {
  const [selectedCurrency, setSelectedCurrency] = useState<string>(initialCurrency);
  const [amountInput, setAmountInput] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<DepositResponseDto | null>(null);

  const depositMutation = useDepositMutation();

  const handleClose = () => {
    idempotencyManager.clearKey('wallet_deposit');
    setAmountInput('');
    setValidationError(null);
    setServerError(null);
    setSuccessResult(null);
    onClose();
  };

  const handleDeposit = async () => {
    setValidationError(null);
    setServerError(null);

    const validation = validateDepositInput(amountInput, selectedCurrency);
    if (!validation.valid || !validation.amountCents) {
      setValidationError(validation.error || 'Invalid amount');
      return;
    }

    const idempotencyKey = idempotencyManager.getOrCreateKey('wallet_deposit');

    try {
      const result = await depositMutation.mutateAsync({
        dto: {
          currency: selectedCurrency,
          amountCents: validation.amountCents.toString()
        },
        idempotencyKey
      });

      idempotencyManager.clearKey('wallet_deposit');
      await FinancialRecoveryStorage.resolveAndRetireRecord();
      setSuccessResult(result);
    } catch (err: any) {
      setServerError(err.message || 'Deposit failed. Please try again.');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-black/70 justify-end sm:justify-center sm:items-center sm:p-4"
      >
        <View className="w-full sm:max-w-md bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl p-6 max-h-[90%] shadow-2xl">
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View className="flex-row justify-between items-center mb-5">
              <Text className="text-white text-xl font-bold tracking-tight">
                Add Money to Wallet
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close deposit modal"
                onPress={handleClose}
                className="w-8 h-8 rounded-full bg-slate-800 items-center justify-center active:bg-slate-700"
              >
                <Text className="text-slate-400 text-sm font-bold">✕</Text>
              </TouchableOpacity>
            </View>

            {successResult ? (
              /* Success View */
              <View className="items-center py-4">
                <View className="w-16 h-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center mb-4">
                  <Text className="text-emerald-400 text-2xl font-black">✓</Text>
                </View>
                <Text className="text-white text-2xl font-black tracking-tight mb-2">
                  Deposit Successful!
                </Text>
                <Text className="text-slate-400 text-xs text-center mb-6 font-medium">
                  Funds credited to your {successResult.currency} balance.
                </Text>

                <View className="bg-slate-800/60 border border-slate-800 rounded-2xl p-4 w-full mb-6">
                  <View className="flex-row justify-between mb-2">
                    <Text className="text-slate-400 text-xs font-medium">Deposited Amount</Text>
                    <Text className="text-white text-xs font-bold">
                      {formatMinorUnits(successResult.depositedAmountCents, successResult.currency)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between mb-2">
                    <Text className="text-slate-400 text-xs font-medium">New Balance</Text>
                    <Text className="text-emerald-400 text-xs font-black">
                      {formatMinorUnits(successResult.currentBalanceCents, successResult.currency)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-slate-400 text-xs font-medium">Reference</Text>
                    <Text className="text-slate-500 text-[11px] font-mono">
                      {successResult.transactionRef.slice(0, 16)}...
                    </Text>
                  </View>
                </View>

                <Button
                  title="Done"
                  onPress={handleClose}
                  className="w-full"
                />
              </View>
            ) : (
              /* Deposit Form */
              <View>
                {/* Currency Selector */}
                <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2 ml-0.5">
                  Select Currency
                </Text>
                <View className="flex-row gap-2 mb-5">
                  {SUPPORTED_CURRENCIES.map((curr) => {
                    const isSelected = selectedCurrency === curr;
                    return (
                      <TouchableOpacity
                        key={curr}
                        accessibilityRole="button"
                        accessibilityLabel={`Select currency ${curr}`}
                        onPress={() => setSelectedCurrency(curr)}
                        className={`flex-1 py-3 rounded-xl items-center border ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-500'
                            : 'bg-slate-800/80 border-slate-700/80 active:bg-slate-700'
                        }`}
                      >
                        <Text
                          className={`text-sm font-bold ${
                            isSelected ? 'text-white' : 'text-slate-400'
                          }`}
                        >
                          {curr}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Amount Input */}
                <Input
                  label={`Deposit Amount (${selectedCurrency})`}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                  value={amountInput}
                  onChangeText={(val) => {
                    setAmountInput(val);
                    if (validationError) setValidationError(null);
                    if (serverError) setServerError(null);
                  }}
                  error={validationError || undefined}
                />

                {/* Quick Amount Chips */}
                <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2 ml-0.5">
                  Quick Amounts
                </Text>
                <View className="flex-row flex-wrap gap-2 mb-6">
                  {QUICK_AMOUNTS.map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      accessibilityRole="button"
                      accessibilityLabel={`Set amount to ${amt}`}
                      onPress={() => {
                        setAmountInput(amt);
                        setValidationError(null);
                      }}
                      className="py-2 px-3.5 rounded-full bg-slate-800 border border-slate-700 active:bg-slate-700"
                    >
                      <Text className="text-slate-300 text-xs font-bold">
                        +{amt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Error Banner */}
                {serverError && (
                  <View
                    accessibilityLiveRegion="assertive"
                    className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 mb-4"
                  >
                    <Text className="text-rose-400 text-xs font-semibold">
                      {serverError}
                    </Text>
                    <Text className="text-slate-400 text-[11px] mt-1 font-medium">
                      Your idempotency key is preserved. You can safely retry.
                    </Text>
                  </View>
                )}

                {/* Submit Button */}
                <Button
                  title={serverError ? 'Retry Deposit' : 'Deposit Funds'}
                  isLoading={depositMutation.isPending}
                  onPress={handleDeposit}
                  className="w-full mb-3"
                />

                <Text className="text-slate-500 text-[11px] text-center font-medium">
                  Simulated atomic funding • Direct PostgreSQL Double-Entry Ledger
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
