import React from 'react';
import { View, Text, Modal, ScrollView, TouchableOpacity } from 'react-native';
import { Button } from '../common/Button';
import { BeneficiaryDto } from '../../types/beneficiary.types';
import { formatMinorUnits } from '../../utils/money';

interface TransferReviewSheetProps {
  visible: boolean;
  beneficiary: BeneficiaryDto | null;
  amountCents: bigint;
  currency: string;
  reference?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Pre-submission transfer confirmation sheet.
 *
 * CRITICAL FINANCIAL SAFETY INVARIANT:
 * Zero client-side fee calculation.
 * Pre-submission review shows transfer amount and disclaims that settlement fees are
 * calculated authoritatively by the backend upon execution.
 */
export const TransferReviewSheet: React.FC<TransferReviewSheetProps> = ({
  visible,
  beneficiary,
  amountCents,
  currency,
  reference,
  onConfirm,
  onCancel
}) => {
  if (!beneficiary) return null;

  const formattedAmount = formatMinorUnits(amountCents, currency);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.75)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: '#0F172A',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 24,
            maxHeight: '85%',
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
              Review Transfer
            </Text>
            <TouchableOpacity onPress={onCancel}>
              <Text style={{ color: '#94A3B8', fontSize: 18, fontWeight: '600' }}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Amount Banner */}
            <View
              style={{
                backgroundColor: '#1E293B',
                borderRadius: 16,
                padding: 20,
                alignItems: 'center',
                marginBottom: 20,
                borderWidth: 1,
                borderColor: '#334155'
              }}
            >
              <Text style={{ color: '#94A3B8', fontSize: 13, marginBottom: 4 }}>
                Total Transfer Amount
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 32, fontWeight: '800' }}>
                {formattedAmount}
              </Text>
            </View>

            {/* Transfer Breakdown */}
            <View
              style={{
                backgroundColor: '#1E293B',
                borderRadius: 14,
                padding: 16,
                marginBottom: 20,
                borderWidth: 1,
                borderColor: '#334155'
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={{ color: '#94A3B8', fontSize: 14 }}>Recipient Name</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                  {beneficiary.name}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={{ color: '#94A3B8', fontSize: 14 }}>Recipient Type</Text>
                <Text style={{ color: '#60A5FA', fontSize: 14, fontWeight: '600' }}>
                  {beneficiary.type === 'BANK' ? 'Bank Account' : 'Internal Peer'}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={{ color: '#94A3B8', fontSize: 14 }}>Account / Identifier</Text>
                <Text style={{ color: '#CBD5E1', fontSize: 13, fontFamily: 'monospace' }}>
                  {beneficiary.accountIdentifier}
                </Text>
              </View>

              {beneficiary.bankName && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 14 }}>Bank Name</Text>
                  <Text style={{ color: '#CBD5E1', fontSize: 14 }}>{beneficiary.bankName}</Text>
                </View>
              )}

              {reference ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 14 }}>Reference</Text>
                  <Text style={{ color: '#CBD5E1', fontSize: 14 }}>{reference}</Text>
                </View>
              ) : null}

              {/* Informative Platform Notice */}
              <View
                style={{
                  borderTopWidth: 1,
                  borderTopColor: '#334155',
                  paddingTop: 12,
                  marginTop: 4
                }}
              >
                <Text style={{ color: '#64748B', fontSize: 12, lineHeight: 16 }}>
                  ℹ️ Applicable platform transfer fees will be debited authoritatively upon execution by the network.
                </Text>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={{ gap: 10, marginBottom: 24 }}>
              <Button
                title="Authorize with PIN"
                onPress={onConfirm}
                style={{ width: '100%', backgroundColor: '#10B981' }}
              />
              <Button
                title="Cancel"
                variant="secondary"
                onPress={onCancel}
                style={{ width: '100%' }}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
