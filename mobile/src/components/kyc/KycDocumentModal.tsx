import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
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
    // Clear transient form state (Never persist or retain document number)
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

      // Clear transient state immediately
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
                marginBottom: 16
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700' }}>
                Identity Verification
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close verification modal"
                onPress={handleClose}
                disabled={submitMutation.isPending}
                style={{ padding: 4 }}
              >
                <Text style={{ color: '#94A3B8', fontSize: 22, fontWeight: '600' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={{ color: '#94A3B8', fontSize: 14, lineHeight: 20, marginBottom: 20 }}>
              Verify your identity using a government-issued document to upgrade your account to Tier 2
              and unlock expanded daily limits.
            </Text>

            {/* API Error Banner */}
            {apiError && (
              <View
                style={{
                  backgroundColor: '#7F1D1D40',
                  borderColor: '#EF4444',
                  borderWidth: 1,
                  borderRadius: 8,
                  padding: 12,
                  marginBottom: 16
                }}
              >
                <Text style={{ color: '#FCA5A5', fontSize: 13, fontWeight: '500' }}>{apiError}</Text>
              </View>
            )}

            {/* Document Type Selector */}
            <Text style={{ color: '#E2E8F0', fontSize: 14, fontWeight: '600', marginBottom: 8 }}>
              Document Type
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
              {DOCUMENT_OPTIONS.map((opt) => {
                const isSelected = documentType === opt.type;
                return (
                  <TouchableOpacity
                    key={opt.type}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${opt.label}`}
                    onPress={() => setDocumentType(opt.type)}
                    disabled={submitMutation.isPending}
                    style={{
                      flex: 1,
                      backgroundColor: isSelected ? '#1E3A8A' : '#1E293B',
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: isSelected ? '#3B82F6' : '#334155',
                      alignItems: 'center'
                    }}
                  >
                    <Text
                      style={{
                        color: isSelected ? '#93C5FD' : '#94A3B8',
                        fontSize: 12,
                        fontWeight: '600',
                        textAlign: 'center'
                      }}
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

            {/* Simulated instant notice */}
            <View
              style={{
                backgroundColor: '#1E293B',
                borderRadius: 8,
                padding: 12,
                marginTop: 12,
                marginBottom: 24,
                borderLeftWidth: 3,
                borderLeftColor: '#38BDF8'
              }}
            >
              <Text style={{ color: '#94A3B8', fontSize: 12, lineHeight: 18 }}>
                ℹ <Text style={{ color: '#E2E8F0', fontWeight: '600' }}>Simulated Instant Approval:</Text> In
                the FinFlow sandbox environment, valid government document numbers are verified instantly
                without manual review delays.
              </Text>
            </View>

            {/* Action Buttons */}
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
              <Button
                variant="secondary"
                title="Cancel"
                onPress={handleClose}
                disabled={submitMutation.isPending}
                style={{ flex: 1 }}
              />
              <Button
                variant="primary"
                title={submitMutation.isPending ? 'Verifying...' : 'Submit Verification'}
                onPress={handleSubmit}
                isLoading={submitMutation.isPending}
                disabled={submitMutation.isPending}
                style={{ flex: 2 }}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
