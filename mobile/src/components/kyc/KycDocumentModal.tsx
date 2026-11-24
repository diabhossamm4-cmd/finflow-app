import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { KycDocumentType } from '../../types/kyc.types';
import { validateKycDocumentInput } from '../../utils/validation';
import { useSubmitKycMutation } from '../../hooks/use-kyc';
import { normalizeApiError } from '../../utils/error-mapping';

export interface KycDocumentModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const DOCUMENT_OPTIONS: { type: KycDocumentType; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { type: 'PASSPORT', label: 'Passport', icon: 'airplane-outline' },
  { type: 'NATIONAL_ID', label: 'National ID', icon: 'card-outline' },
  { type: 'DRIVERS_LICENSE', label: "Driver's License", icon: 'car-outline' }
];

export function KycDocumentModal({ visible, onClose, onSuccess }: KycDocumentModalProps) {
  const [documentType, setDocumentType] = useState<KycDocumentType>('PASSPORT');
  const [documentNumber, setDocumentNumber] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const submitMutation = useSubmitKycMutation();

  const handleClose = () => {
    setDocumentNumber('');
    setFieldErrors({});
    setApiError(null);
    onClose();
  };

  const handleSubmit = async () => {
    setFieldErrors({});
    setApiError(null);

    const validation = validateKycDocumentInput({ documentType, documentNumber });
    if (!validation.valid || !validation.parsed) {
      setFieldErrors(validation.errors);
      return;
    }

    try {
      await submitMutation.mutateAsync({
        documentType: validation.parsed.documentType,
        documentNumber: validation.parsed.documentNumber
      });

      setDocumentNumber('');
      onSuccess?.();
      handleClose();
    } catch (err) {
      const normalized = normalizeApiError(err);
      setApiError(normalized.message || 'Failed to submit KYC verification. Please try again.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4"
      >
        <View className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-[32px] sm:rounded-3xl p-6 max-h-[90%] shadow-2xl">
          {/* Sheet Handle */}
          <View className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-5 sm:hidden" />

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View className="flex-row justify-between items-center mb-3">
              <View>
                <Text className="text-slate-900 dark:text-white text-xl font-black tracking-tight">
                  Identity Verification
                </Text>
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
                  Upgrade your account to Tier 2 limits
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close verification modal"
                onPress={handleClose}
                disabled={submitMutation.isPending}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center active:opacity-60"
              >
                <Ionicons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* API Error Banner */}
            {apiError && (
              <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4 flex-row items-center">
                <Ionicons name="alert-circle" size={16} color="#F43F5E" style={{ marginRight: 8 }} />
                <Text className="text-rose-600 dark:text-rose-400 text-xs font-bold flex-1">{apiError}</Text>
              </View>
            )}

            {/* Document Type Selector */}
            <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-2 ml-0.5">
              Select Document Type
            </Text>
            <View className="flex-row gap-2 mb-4">
              {DOCUMENT_OPTIONS.map((opt) => {
                const isSelected = documentType === opt.type;
                return (
                  <TouchableOpacity
                    key={opt.type}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${opt.label}`}
                    onPress={() => setDocumentType(opt.type)}
                    disabled={submitMutation.isPending}
                    className={`flex-1 py-3 px-2 rounded-2xl border items-center transition-all ${
                      isSelected
                        ? 'bg-indigo-600 border-indigo-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 active:bg-slate-100'
                    }`}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={18}
                      color={isSelected ? '#FFFFFF' : '#64748B'}
                      style={{ marginBottom: 4 }}
                    />
                    <Text
                      className={`text-xs font-bold text-center ${
                        isSelected ? 'text-white' : 'text-slate-700 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Document Number Input */}
            <Input
              label="Document Number"
              placeholder={
                documentType === 'PASSPORT'
                  ? 'e.g. P987654321'
                  : documentType === 'NATIONAL_ID'
                  ? 'e.g. ID-123456789'
                  : 'e.g. DL.2026.XYZ'
              }
              value={documentNumber}
              onChangeText={setDocumentNumber}
              autoCapitalize="characters"
              error={fieldErrors.documentNumber}
              editable={!submitMutation.isPending}
            />

            {/* Notice */}
            <View className="bg-slate-50 dark:bg-slate-950/80 rounded-2xl p-3.5 mb-5 border border-slate-200 dark:border-slate-800">
              <View className="flex-row items-center mb-1">
                <Ionicons name="information-circle" size={16} color="#6366F1" style={{ marginRight: 6 }} />
                <Text className="text-slate-900 dark:text-slate-200 text-xs font-bold">Simulated Sandbox Approval</Text>
              </View>
              <Text className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed font-medium">
                In this test environment, valid format government document numbers are verified and applied in real time.
              </Text>
            </View>

            {/* Action Buttons */}
            <View className="flex-row gap-3 mb-4">
              <Button
                variant="secondary"
                title="Cancel"
                onPress={handleClose}
                disabled={submitMutation.isPending}
                className="flex-1"
              />
              <Button
                variant="primary"
                title={submitMutation.isPending ? 'Verifying...' : 'Submit ID'}
                onPress={handleSubmit}
                isLoading={submitMutation.isPending}
                disabled={submitMutation.isPending}
                className="flex-1 shadow-md shadow-indigo-600/30"
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
