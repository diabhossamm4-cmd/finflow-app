import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { formatMinorUnits } from '../../utils/money';

interface BalanceCardProps {
  currency: string;
  amountCents: string;
  formatted?: string;
  isPrimary?: boolean;
  onAddMoney?: () => void;
}

const CURRENCY_META: Record<string, { symbol: string; name: string; color: string }> = {
  USD: { symbol: '$', name: 'US Dollar', color: '#10B981' },
  EUR: { symbol: '€', name: 'Euro', color: '#3B82F6' },
  GBP: { symbol: '£', name: 'British Pound', color: '#8B5CF6' },
  EGP: { symbol: 'E£', name: 'Egyptian Pound', color: '#F59E0B' }
};

export const BalanceCard: React.FC<BalanceCardProps> = ({
  currency,
  amountCents,
  isPrimary = false,
  onAddMoney
}) => {
  const meta = CURRENCY_META[currency.toUpperCase()] || {
    symbol: currency,
    name: currency,
    color: '#64748B'
  };

  const displayBalance = formatMinorUnits(amountCents);

  if (isPrimary) {
    return (
      <View
        accessibilityRole="summary"
        accessibilityLabel={`Primary Balance: ${displayBalance} ${currency}`}
        style={{
          backgroundColor: '#1E293B',
          borderRadius: 16,
          padding: 24,
          marginBottom: 20,
          borderWidth: 1,
          borderColor: '#334155'
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: meta.color + '25',
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 10
              }}
            >
              <Text style={{ color: meta.color, fontSize: 18, fontWeight: 'bold' }}>
                {meta.symbol}
              </Text>
            </View>
            <View>
              <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }}>
                {meta.name}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 12 }}>
                Primary Account • {currency}
              </Text>
            </View>
          </View>

          <View
            style={{
              backgroundColor: '#10B98120',
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 6
            }}
          >
            <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '700' }}>
              ACTIVE
            </Text>
          </View>
        </View>

        <Text style={{ color: '#94A3B8', fontSize: 13, marginBottom: 4 }}>
          Available Balance
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 32, fontWeight: '800', letterSpacing: -0.5, marginBottom: 16 }}>
          {meta.symbol} {displayBalance}
        </Text>

        {onAddMoney && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Add money to ${currency} wallet`}
            onPress={onAddMoney}
            style={{
              backgroundColor: '#3B82F6',
              paddingVertical: 12,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>
              + Add Money
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // Multi-Currency grid/list item
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`${meta.name} Balance: ${displayBalance} ${currency}`}
      style={{
        backgroundColor: '#1E293B',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#334155',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: meta.color + '20',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 12
          }}
        >
          <Text style={{ color: meta.color, fontSize: 18, fontWeight: 'bold' }}>
            {meta.symbol}
          </Text>
        </View>
        <View>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }}>
            {currency}
          </Text>
          <Text style={{ color: '#94A3B8', fontSize: 13 }}>
            {meta.name}
          </Text>
        </View>
      </View>

      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700' }}>
          {displayBalance}
        </Text>
        {onAddMoney && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Deposit ${currency}`}
            onPress={onAddMoney}
            style={{ marginTop: 4 }}
          >
            <Text style={{ color: '#3B82F6', fontSize: 13, fontWeight: '600' }}>
              + Deposit
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};
