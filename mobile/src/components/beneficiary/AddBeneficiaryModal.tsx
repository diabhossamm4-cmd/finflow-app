import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { CurrencyCode } from '../../types/money.types';
import { BeneficiaryType } from '../../types/beneficiary.types';
import { useCreateBeneficiaryMutation } from '../../hooks/use-beneficiaries';

interface AddBeneficiaryModalProps {
  visible: boolean;
  onClose: () => void;
  defaultCurrency?: CurrencyCode;
}

const SUPPORTED_CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'EGP'];

export const AddBeneficiaryModal: React.FC<AddBeneficiaryModalProps> = ({
  visible,
  onClose,
  defaultCurrency = 'USD'
}) => {
  const [type, setType] = useState<BeneficiaryType>('BANK');
  const [name, setName] = useState('');
  const [accountIdentifier, setAccountIdentifier] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [bankName, setBankName] = useState('');
  const [country, setCountry] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useCreateBeneficiaryMutation();

  const handleClose = () => {
    setName('');
    setAccountIdentifier('');
    setBankName('');
    setCountry('');
    setFormError(null);
    onClose();
  };

  const handleSave = async () => {
    setFormError(null);

    const cleanName = name.trim();
    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      setFormError('Recipient name must be between 2 and 100 characters');
      return;
    }

    const cleanAccount = accountIdentifier.trim();
    if (!cleanAccount || cleanAccount.length < 3 || cleanAccount.length > 50) {
      setFormError(
        type === 'BANK'
          ? 'Account number / IBAN must be between 3 and 50 characters'
          : 'Recipient email or UUID must be between 3 and 50 characters'
      );
      return;
    }

    const cleanCountry = country.trim().toUpperCase();
    if (cleanCountry && !/^[A-Z]{2,3}$/.test(cleanCountry)) {
      setFormError('Country must be a 2 or 3-letter ISO code (e.g. USA, EGY, GBR, DEU)');
      return;
    }

    try {
      await createMutation.mutateAsync({
        name: cleanName,
        type,
        accountIdentifier: cleanAccount,
        currency,
        ...(type === 'BANK' && bankName.trim() ? { bankName: bankName.trim() } : {}),
        ...(cleanCountry ? { country: cleanCountry } : {})
      });
      handleClose();
    } catch (err: any) {
      setFormError(err.message || 'Failed to register recipient. Please try again.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4"
      >
        <View className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-[32px] sm:rounded-3xl p-6 max-h-[90%] shadow-2xl">
          {/* Sheet Handle */}
          <View className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-5 sm:hidden" />

          {/* Header */}
          <View className="flex-row justify-between items-center mb-5">
            <View>
              <Text className="text-slate-900 dark:text-white text-xl font-black tracking-tight">
                Add Beneficiary
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
                Save a trusted recipient for instant transfers
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              accessibilityRole="button"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center active:opacity-60"
            >
              <Ionicons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Recipient Type Segmented Control */}
            <View className="flex-row bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-1 mb-5">
              <TouchableOpacity
                onPress={() => setType('BANK')}
                className={`flex-1 py-2.5 items-center rounded-xl transition-all ${
                  type === 'BANK' ? 'bg-indigo-600 shadow-sm' : 'bg-transparent'
                }`}
              >
                <View className="flex-row items-center">
                  <Ionicons
                    name="business"
                    size={14}
                    color={type === 'BANK' ? '#FFFFFF' : '#64748B'}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    className={`text-xs font-bold ${
                      type === 'BANK' ? 'text-white' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Bank Account
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setType('INTERNAL')}
                className={`flex-1 py-2.5 items-center rounded-xl transition-all ${
                  type === 'INTERNAL' ? 'bg-purple-600 shadow-sm' : 'bg-transparent'
                }`}
              >
                <View className="flex-row items-center">
                  <Ionicons
                    name="people"
                    size={14}
                    color={type === 'INTERNAL' ? '#FFFFFF' : '#64748B'}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    className={`text-xs font-bold ${
                      type === 'INTERNAL' ? 'text-white' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    FinFlow Peer
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Currency Selector */}
            <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-2 ml-0.5">
              Recipient Currency
            </Text>
            <View className="flex-row gap-2 mb-4">
              {SUPPORTED_CURRENCIES.map((curr) => {
                const isSelected = currency === curr;
                return (
                  <TouchableOpacity
                    key={curr}
                    onPress={() => setCurrency(curr)}
                    className={`flex-1 py-2.5 items-center rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-indigo-600 border-indigo-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 active:bg-slate-100'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        isSelected ? 'text-white' : 'text-slate-700 dark:text-slate-400'
                      }`}
                    >
                      {curr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Recipient Full Name */}
            <Input
              label="Recipient Legal Name"
              placeholder="e.g. Jane Doe"
              value={name}
              onChangeText={setName}
            />

            {/* Account Identifier */}
            <Input
              label={type === 'BANK' ? 'IBAN / Bank Account Number' : 'Peer Email or User ID'}
              placeholder={type === 'BANK' ? 'e.g. US880001000200030004' : 'e.g. peer@finflow.local'}
              value={accountIdentifier}
              onChangeText={setAccountIdentifier}
              autoCapitalize={type === 'BANK' ? 'characters' : 'none'}
              keyboardType={type === 'INTERNAL' ? 'email-address' : 'default'}
            />

            {/* Bank Name (Bank only) */}
            {type === 'BANK' && (
              <Input
                label="Bank Name (Optional)"
                placeholder="e.g. JPMorgan Chase"
                value={bankName}
                onChangeText={setBankName}
              />
            )}

            {/* Country (Bank only) */}
            {type === 'BANK' && (
              <Input
                label="Country Code (Optional ISO: USA, EGY, GBR, DEU)"
                placeholder="e.g. USA"
                value={country}
                onChangeText={setCountry}
                autoCapitalize="characters"
                maxLength={3}
              />
            )}

            {/* Error Message */}
            {formError && (
              <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4 flex-row items-center">
                <Ionicons name="alert-circle" size={16} color="#F43F5E" style={{ marginRight: 8 }} />
                <Text className="text-rose-600 dark:text-rose-400 text-xs font-bold flex-1">{formError}</Text>
              </View>
            )}

            {/* Buttons */}
            <View className="gap-2.5 mt-3 mb-6">
              <Button
                title="Save Beneficiary"
                onPress={handleSave}
                isLoading={createMutation.isPending}
                className="w-full shadow-md shadow-indigo-600/30"
              />
              <Button
                title="Cancel"
                variant="secondary"
                onPress={handleClose}
                disabled={createMutation.isPending}
                className="w-full"
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
