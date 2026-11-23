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

    // Validation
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
        style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.7)', justifyContent: 'flex-end' }}
      >
        <View
          style={{
            backgroundColor: '#0F172A',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 24,
            maxHeight: '90%',
            borderWidth: 1,
            borderColor: '#1E293B'
          }}
        >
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
              Add New Beneficiary
            </Text>
            <TouchableOpacity onPress={handleClose} accessibilityRole="button">
              <Text style={{ color: '#94A3B8', fontSize: 18, fontWeight: '600' }}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Recipient Type Segmented Control */}
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: '#1E293B',
                borderRadius: 12,
                padding: 4,
                marginBottom: 20
              }}
            >
              <TouchableOpacity
                onPress={() => setType('BANK')}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  alignItems: 'center',
                  borderRadius: 8,
                  backgroundColor: type === 'BANK' ? '#3B82F6' : 'transparent'
                }}
              >
                <Text
                  style={{
                    color: type === 'BANK' ? '#FFFFFF' : '#94A3B8',
                    fontSize: 14,
                    fontWeight: '700'
                  }}
                >
                  Bank Account
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setType('INTERNAL')}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  alignItems: 'center',
                  borderRadius: 8,
                  backgroundColor: type === 'INTERNAL' ? '#8B5CF6' : 'transparent'
                }}
              >
                <Text
                  style={{
                    color: type === 'INTERNAL' ? '#FFFFFF' : '#94A3B8',
                    fontSize: 14,
                    fontWeight: '700'
                  }}
                >
                  FinFlow Peer
                </Text>
              </TouchableOpacity>
            </View>

            {/* Currency Selector */}
            <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '600', marginBottom: 8 }}>
              RECIPIENT CURRENCY
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
              {SUPPORTED_CURRENCIES.map((curr) => {
                const isSelected = currency === curr;
                return (
                  <TouchableOpacity
                    key={curr}
                    onPress={() => setCurrency(curr)}
                    style={{
                      flex: 1,
                      paddingVertical: 10,
                      alignItems: 'center',
                      borderRadius: 10,
                      borderWidth: 1,
                      backgroundColor: isSelected ? '#3B82F620' : '#1E293B',
                      borderColor: isSelected ? '#3B82F6' : '#334155'
                    }}
                  >
                    <Text
                      style={{
                        color: isSelected ? '#60A5FA' : '#94A3B8',
                        fontWeight: '700',
                        fontSize: 14
                      }}
                    >
                      {curr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Recipient Full Name */}
            <Input
              label="Recipient Full Name"
              placeholder="e.g. Jane Doe"
              value={name}
              onChangeText={setName}
            />

            {/* Account Identifier */}
            <Input
              label={type === 'BANK' ? 'IBAN / Account Number' : 'Peer Email or UUID'}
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
                <Text style={{ color: '#FCA5A5', fontSize: 13 }}>{formError}</Text>
              </View>
            )}

            {/* Buttons */}
            <View style={{ gap: 10, marginTop: 12, marginBottom: 24 }}>
              <Button
                title="Save Beneficiary"
                onPress={handleSave}
                isLoading={createMutation.isPending}
                style={{ width: '100%' }}
              />
              <Button
                title="Cancel"
                variant="secondary"
                onPress={handleClose}
                disabled={createMutation.isPending}
                style={{ width: '100%' }}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
