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

const DOCUMENT_OPTIONS: { type: KycDocumentType; label: string }[] = [
  { type: 'PASSPORT', label: 'Passport' },
  { type: 'NATIONAL_ID', label: 'National ID' },
  { type: 'DRIVERS_LICENSE', label: "Driver's License" }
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
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4"
      >
        <View className="w-full sm:max-w-md bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl p-6 max-h-[90%] shadow-2xl">
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View className="flex-row justify-between items-center mb-4">
              <Text className="text-white text-xl font-bold tracking-tight">
                Identity Verification
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close verification modal"
                onPress={handleClose}
                disabled={submitMutation.isPending}
                className="w-8 h-8 rounded-full bg-slate-800 items-center justify-center active:bg-slate-700"
              >
                <Text className="text-slate-400 text-sm font-bold">✕</Text>
              </TouchableOpacity>
            </View>

            <Text className="text-slate-400 text-xs leading-relaxed mb-5 font-medium">
              Verify your identity using a government-issued document to upgrade your account to Tier 2
              and unlock expanded daily limits.
            </Text>

            {/* API Error Banner */}
            {apiError && (
              <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3 mb-4">
                <Text className="text-rose-400 text-xs font-semibold">{apiError}</Text>
              </View>
            )}

            {/* Document Type Selector */}
            <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2 ml-0.5">
              Document Type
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
                    className={`flex-1 py-2.5 px-2 rounded-xl border items-center ${
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500'
                        : 'bg-slate-950 border-slate-800 active:bg-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold text-center ${
                        isSelected ? 'text-indigo-400' : 'text-slate-400'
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
            <View className="bg-slate-950/80 rounded-xl p-3 mt-1 mb-5 border-l-4 border-indigo-500">
              <Text className="text-slate-400 text-xs leading-relaxed font-medium">
                ℹ <Text className="text-slate-200 font-bold">Simulated Approval:</Text> In
                the FinFlow sandbox environment, valid government document numbers are verified instantly.
              </Text>
            </View>

            {/* Action Buttons */}
            <View className="flex-row gap-3 mb-3">
              <Button
                variant="secondary"
                title="Cancel"
                onPress={handleClose}
                disabled={submitMutation.isPending}
                className="flex-1"
              />
              <Button
                variant="primary"
                title={submitMutation.isPending ? 'Verifying...' : 'Submit Verification'}
                onPress={handleSubmit}
                isLoading={submitMutation.isPending}
                disabled={submitMutation.isPending}
                className="flex-1"
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
