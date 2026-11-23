import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { KycTier, KycStatus, KycDocumentType } from '../../types/kyc.types';

export interface KycTierCardProps {
  tier: KycTier;
  status: KycStatus;
  documentType?: KycDocumentType | null;
  documentRefMasked?: string | null;
  onOpenVerification?: () => void;
}

export function KycTierCard({
  tier,
  status,
  documentType,
  documentRefMasked,
  onOpenVerification
}: KycTierCardProps) {
  const isVerified = status === 'VERIFIED';

  return (
    <View
      style={{
        backgroundColor: '#1E293B',
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: isVerified ? '#10B98140' : '#F59E0B40',
        marginBottom: 20
      }}
    >
      {/* Tier Header & Badge */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <View>
          <Text style={{ color: '#94A3B8', fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Account Verification
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginTop: 2 }}>
            {isVerified ? 'Tier 2 (Verified)' : 'Tier 1 (Unverified)'}
          </Text>
        </View>

        <View
          style={{
            backgroundColor: isVerified ? '#10B98120' : '#F59E0B20',
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: isVerified ? '#10B98140' : '#F59E0B40'
          }}
        >
          <Text style={{ color: isVerified ? '#10B981' : '#F59E0B', fontSize: 13, fontWeight: '700' }}>
            {isVerified ? '✓ VERIFIED' : '⚠ UNVERIFIED'}
          </Text>
        </View>
      </View>

      {/* Description */}
      <Text style={{ color: '#94A3B8', fontSize: 14, lineHeight: 20, marginBottom: 16 }}>
        {isVerified
          ? 'Your identity has been verified. You have access to expanded daily transfer and exchange limits up to $10,000 USD.'
          : 'Complete simulated government ID verification to increase your daily transaction limits from $1,000 to $10,000 USD.'}
      </Text>

      {/* Verified Document Info or Upgrade Button */}
      {isVerified ? (
        <View
          style={{
            backgroundColor: '#0F172A',
            padding: 12,
            borderRadius: 8,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <Text style={{ color: '#64748B', fontSize: 13 }}>
            Document: <Text style={{ color: '#E2E8F0', fontWeight: '500' }}>{documentType || 'PASSPORT'}</Text>
          </Text>
          <Text style={{ color: '#64748B', fontSize: 13 }}>
            Ref: <Text style={{ color: '#38BDF8', fontWeight: '600' }}>{documentRefMasked || '****'}</Text>
          </Text>
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Verify identity to upgrade limits"
          onPress={onOpenVerification}
          style={{
            backgroundColor: '#3B82F6',
            paddingVertical: 12,
            borderRadius: 10,
            alignItems: 'center'
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>
            Verify Identity (Upgrade Limits)
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
