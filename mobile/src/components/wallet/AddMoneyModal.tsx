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
import { Ionicons } from '@expo/vector-icons';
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

const SUPPORTED_CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound' }
];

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
        className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4"
      >
        <View className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-[32px] sm:rounded-3xl p-6 max-h-[90%] shadow-2xl">
          {/* Sheet Drag Indicator */}
          <View className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-5 sm:hidden" />

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View className="flex-row justify-between items-center mb-5">
              <View>
                <Text className="text-slate-900 dark:text-white text-xl font-black tracking-tight">
                  Add Money to Wallet
                </Text>
                <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
                  Instant atomic deposit into balance
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close deposit modal"
                onPress={handleClose}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center active:opacity-60"
              >
                <Ionicons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {successResult ? (
              /* Success View */
              <View className="items-center py-4">
                <View className="w-16 h-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center mb-4 shadow-sm">
                  <Ionicons name="checkmark-circle" size={36} color="#10B981" />
                </View>
                <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight mb-1 text-center">
                  Deposit Successful!
                </Text>
                <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mb-6 font-medium">
                  Funds have been settled into your {successResult.currency} balance.
                </Text>

                <View className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 w-full mb-6">
                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Amount Deposited</Text>
                    <Text className="text-slate-900 dark:text-white text-sm font-bold">
                      {formatMinorUnits(successResult.depositedAmountCents, successResult.currency)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Updated Balance</Text>
                    <Text className="text-emerald-600 dark:text-emerald-400 text-sm font-extrabold">
                      {formatMinorUnits(successResult.currentBalanceCents, successResult.currency)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                    <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Reference</Text>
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
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-2 ml-0.5">
                  Deposit Currency
                </Text>
                <View className="flex-row gap-2 mb-5">
                  {SUPPORTED_CURRENCIES.map((curr) => {
                    const isSelected = selectedCurrency === curr.code;
                    return (
                      <TouchableOpacity
                        key={curr.code}
                        accessibilityRole="button"
                        accessibilityLabel={`Select currency ${curr.code}`}
                        onPress={() => setSelectedCurrency(curr.code)}
                        className={`flex-1 py-3 rounded-2xl items-center border transition-all ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600 shadow-md shadow-indigo-600/30'
                            : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 active:bg-slate-200'
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold ${
                            isSelected ? 'text-white' : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {curr.code}
                        </Text>
                        <Text
                          className={`text-[10px] font-medium mt-0.5 ${
                            isSelected ? 'text-indigo-200' : 'text-slate-400'
                          }`}
                        >
                          {curr.symbol}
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
                  className="text-xl font-bold"
                />

                {/* Quick Amount Chips */}
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-2 ml-0.5">
                  Quick Amount Presets
                </Text>
                <View className="flex-row flex-wrap gap-2 mb-6">
                  {QUICK_AMOUNTS.map((amt) => {
                    const isChosen = amountInput === amt;
                    return (
                      <TouchableOpacity
                        key={amt}
                        accessibilityRole="button"
                        accessibilityLabel={`Set amount to ${amt}`}
                        onPress={() => {
                          setAmountInput(amt);
                          setValidationError(null);
                        }}
                        className={`py-2 px-4 rounded-full border transition-all ${
                          isChosen
                            ? 'bg-indigo-600 border-indigo-600'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 active:bg-slate-200'
                        }`}
                      >
                        <Text className={`text-xs font-bold ${isChosen ? 'text-white' : 'text-slate-700 dark:text-slate-300'}`}>
                          +{amt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Error Banner */}
                {serverError && (
                  <View
                    accessibilityLiveRegion="assertive"
                    className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4"
                  >
                    <Text className="text-rose-500 dark:text-rose-400 text-xs font-bold">
                      {serverError}
                    </Text>
                    <Text className="text-slate-500 text-[11px] mt-1 font-medium">
                      Idempotency lock active. Retry safely without double-charging.
                    </Text>
                  </View>
                )}

                {/* Submit Button */}
                <Button
                  title={serverError ? 'Retry Deposit' : 'Confirm & Deposit'}
                  isLoading={depositMutation.isPending}
                  onPress={handleDeposit}
                  className="w-full mb-3"
                />

                <Text className="text-slate-400 text-[11px] text-center font-medium">
                  🔒 Atomic Double-Entry Ledger Guaranteed
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
