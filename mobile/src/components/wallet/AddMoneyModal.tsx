import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator
} from 'react-native';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { useDepositMutation } from '../../hooks/use-wallet';
import { idempotencyManager } from '../../utils/idempotency';
import { validateDepositInput } from '../../utils/validation';
import { formatMinorUnits } from '../../utils/money';
import { DepositResponseDto } from '../../types/wallet.types';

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
    // Only retire active idempotency key on explicit completion or complete dismissal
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

    // 1. Client-side input validation (Zero floating-point arithmetic)
    const validation = validateDepositInput(amountInput, selectedCurrency);
    if (!validation.valid || !validation.amountCents) {
      setValidationError(validation.error || 'Invalid amount');
      return;
    }

    // 2. Cryptographic Idempotency Key (Preserved across retries!)
    const idempotencyKey = idempotencyManager.getOrCreateKey('wallet_deposit');

    try {
      const result = await depositMutation.mutateAsync({
        dto: {
          currency: selectedCurrency,
          amountCents: validation.amountCents.toString()
        },
        idempotencyKey
      });

      // 3. Success: Retires idempotency key and reveals confirmation
      idempotencyManager.clearKey('wallet_deposit');
      setSuccessResult(result);
    } catch (err: any) {
      // Failure: Preserve the idempotency key in idempotencyManager so retry uses the EXACT same key!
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
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.7)',
          justifyContent: 'flex-end'
        }}
      >
        <View
          style={{
            backgroundColor: '#0F172A',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 24,
            maxHeight: '90%',
            borderWidth: 1,
            borderColor: '#334155'
          }}
        >
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 20
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700' }}>
                Add Money to Wallet
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close deposit modal"
                onPress={handleClose}
                style={{ padding: 4 }}
              >
                <Text style={{ color: '#94A3B8', fontSize: 22, fontWeight: 'bold' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {successResult ? (
              /* Success View */
              <View style={{ alignItems: 'center', paddingVertical: 16 }}>
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    backgroundColor: '#10B98120',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 16
                  }}
                >
                  <Text style={{ color: '#10B981', fontSize: 32, fontWeight: 'bold' }}>✓</Text>
                </View>
                <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginBottom: 8 }}>
                  Deposit Successful!
                </Text>
                <Text style={{ color: '#94A3B8', fontSize: 14, textAlign: 'center', marginBottom: 20 }}>
                  Funds have been credited to your {successResult.currency} balance.
                </Text>

                <View
                  style={{
                    backgroundColor: '#1E293B',
                    borderRadius: 12,
                    padding: 16,
                    width: '100%',
                    marginBottom: 24
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 13 }}>Deposited Amount</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                      {formatMinorUnits(successResult.depositedAmountCents, successResult.currency)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 13 }}>New Balance</Text>
                    <Text style={{ color: '#10B981', fontSize: 14, fontWeight: '700' }}>
                      {formatMinorUnits(successResult.currentBalanceCents, successResult.currency)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: '#94A3B8', fontSize: 13 }}>Reference</Text>
                    <Text style={{ color: '#64748B', fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }}>
                      {successResult.transactionRef}
                    </Text>
                  </View>
                </View>

                <Button
                  title="Done"
                  onPress={handleClose}
                  style={{ width: '100%' }}
                />
              </View>
            ) : (
              /* Deposit Form */
              <View>
                {/* Currency Selector */}
                <Text style={{ color: '#94A3B8', fontSize: 14, fontWeight: '500', marginBottom: 8 }}>
                  Select Currency
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
                  {SUPPORTED_CURRENCIES.map((curr) => {
                    const isSelected = selectedCurrency === curr;
                    return (
                      <TouchableOpacity
                        key={curr}
                        accessibilityRole="button"
                        accessibilityLabel={`Select currency ${curr}`}
                        onPress={() => setSelectedCurrency(curr)}
                        style={{
                          flex: 1,
                          paddingVertical: 12,
                          borderRadius: 8,
                          backgroundColor: isSelected ? '#3B82F6' : '#1E293B',
                          alignItems: 'center',
                          borderWidth: 1,
                          borderColor: isSelected ? '#60A5FA' : '#334155'
                        }}
                      >
                        <Text
                          style={{
                            color: isSelected ? '#FFFFFF' : '#94A3B8',
                            fontSize: 15,
                            fontWeight: '700'
                          }}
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
                <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '500', marginBottom: 8 }}>
                  Quick Amounts
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
                  {QUICK_AMOUNTS.map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      accessibilityRole="button"
                      accessibilityLabel={`Set amount to ${amt}`}
                      onPress={() => {
                        setAmountInput(amt);
                        setValidationError(null);
                      }}
                      style={{
                        paddingVertical: 8,
                        paddingHorizontal: 14,
                        borderRadius: 20,
                        backgroundColor: '#1E293B',
                        borderWidth: 1,
                        borderColor: '#334155'
                      }}
                    >
                      <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '600' }}>
                        +{amt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Error Banner */}
                {serverError && (
                  <View
                    accessibilityLiveRegion="assertive"
                    style={{
                      backgroundColor: '#EF444420',
                      borderWidth: 1,
                      borderColor: '#EF4444',
                      borderRadius: 8,
                      padding: 12,
                      marginBottom: 16
                    }}
                  >
                    <Text style={{ color: '#EF4444', fontSize: 13, fontWeight: '500' }}>
                      {serverError}
                    </Text>
                    <Text style={{ color: '#94A3B8', fontSize: 11, marginTop: 4 }}>
                      Your idempotency key is preserved. You can safely retry.
                    </Text>
                  </View>
                )}

                {/* Submit / Retry Button */}
                <Button
                  title={serverError ? 'Retry Deposit' : 'Deposit Funds'}
                  isLoading={depositMutation.isPending}
                  onPress={handleDeposit}
                  style={{ width: '100%', marginBottom: 12 }}
                />

                <Text style={{ color: '#64748B', fontSize: 12, textAlign: 'center' }}>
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
