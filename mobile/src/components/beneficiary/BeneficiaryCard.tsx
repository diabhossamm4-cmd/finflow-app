import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { BeneficiaryDto } from '../../types/beneficiary.types';

interface BeneficiaryCardProps {
  beneficiary: BeneficiaryDto;
  onPress: (beneficiary: BeneficiaryDto) => void;
  isSelected?: boolean;
}

export const BeneficiaryCard: React.FC<BeneficiaryCardProps> = ({
  beneficiary,
  onPress,
  isSelected = false
}) => {
  const isBank = beneficiary.type === 'BANK';
  const isInactive = beneficiary.status === 'INACTIVE';

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onPress(beneficiary)}
      disabled={isInactive}
      style={{
        backgroundColor: isSelected ? '#1E293B' : '#111827',
        borderColor: isSelected ? '#3B82F6' : '#1F2937',
        borderWidth: 1,
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
        opacity: isInactive ? 0.5 : 1
      }}
      accessibilityRole="button"
      accessibilityLabel={`Beneficiary ${beneficiary.name}, ${beneficiary.currency}`}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
              {beneficiary.name}
            </Text>
            {/* Type badge */}
            <View
              style={{
                backgroundColor: isBank ? '#3B82F620' : '#8B5CF620',
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: isBank ? '#3B82F640' : '#8B5CF640'
              }}
            >
              <Text
                style={{
                  color: isBank ? '#60A5FA' : '#A78BFA',
                  fontSize: 10,
                  fontWeight: '700'
                }}
              >
                {isBank ? 'BANK' : 'PEER'}
              </Text>
            </View>
          </View>

          <Text style={{ color: '#94A3B8', fontSize: 13, marginBottom: 2 }}>
            {isBank ? (beneficiary.bankName || 'Bank Account') : 'Internal FinFlow Wallet'}
          </Text>

          <Text style={{ color: '#64748B', fontSize: 12, fontFamily: 'monospace' }} numberOfLines={1}>
            {beneficiary.accountIdentifier}
          </Text>
        </View>

        <View style={{ alignItems: 'flex-end' }}>
          <View
            style={{
              backgroundColor: '#1E293B',
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: '#334155'
            }}
          >
            <Text style={{ color: '#F8FAFC', fontSize: 12, fontWeight: '700' }}>
              {beneficiary.currency}
            </Text>
          </View>
          {beneficiary.country ? (
            <Text style={{ color: '#64748B', fontSize: 11, marginTop: 4 }}>
              {beneficiary.country}
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
};
