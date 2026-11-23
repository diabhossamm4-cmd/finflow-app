import React from 'react';
import { View, Text } from 'react-native';

export interface KycLimitGaugeProps {
  label: string;
  usageCents: string;
  limitCents: string;
  formattedUsage: string;
  formattedLimit: string;
  formattedRemaining: string;
  currency: string;
}

/**
 * KycLimitGauge
 *
 * CRITICAL FINANCIAL & ARCHITECTURAL INVARIANT:
 * This component is STRICTLY A VISUAL UI PRESENTATION COMPONENT.
 * It MUST NEVER participate in financial authorization, client-side pre-flight clearance,
 * or transaction eligibility checks. The backend PostgreSQL transaction lock is the sole authority.
 *
 * All mathematics are performed with BigInt scale multiplication before integer division
 * to guarantee zero floating-point inaccuracies. Integer floor truncation is explicitly documented.
 */
export function KycLimitGauge({
  label,
  usageCents,
  limitCents,
  formattedUsage,
  formattedLimit,
  formattedRemaining,
  currency
}: KycLimitGaugeProps) {
  let percentInt = 0;
  let progressWidth = 0;

  try {
    const usage = BigInt(usageCents || '0');
    const limit = BigInt(limitCents || '0');

    if (limit > 0n) {
      // Scale multiplication (usage * 100n) before integer division provides deterministic integer percentage
      percentInt = Number((usage * 100n) / limit);
      progressWidth = Math.max(0, Math.min(100, percentInt));
    }
  } catch {
    percentInt = 0;
    progressWidth = 0;
  }

  // Visual warning colors: normal (emerald), near limit >=80% (amber), reached limit >=100% (red)
  const isNearLimit = percentInt >= 80 && percentInt < 100;
  const isAtOrExceeded = percentInt >= 100;

  const barColor = isAtOrExceeded ? '#EF4444' : isNearLimit ? '#F59E0B' : '#10B981';

  return (
    <View
      style={{
        backgroundColor: '#1E293B',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#334155',
        marginBottom: 12
      }}
    >
      {/* Header: Label and Percentage */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '600' }}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ color: barColor, fontSize: 13, fontWeight: '700' }}>
            {percentInt}% used
          </Text>
        </View>
      </View>

      {/* Progress Track */}
      <View
        style={{
          height: 8,
          backgroundColor: '#0F172A',
          borderRadius: 4,
          overflow: 'hidden',
          marginBottom: 10
        }}
      >
        <View
          style={{
            height: '100%',
            width: `${progressWidth}%`,
            backgroundColor: barColor,
            borderRadius: 4
          }}
        />
      </View>

      {/* Details Row: Usage vs Limit & Remaining */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: '#94A3B8', fontSize: 12 }}>
          Used: <Text style={{ color: '#E2E8F0', fontWeight: '500' }}>{formattedUsage}</Text> / {formattedLimit}
        </Text>
        <Text style={{ color: '#94A3B8', fontSize: 12 }}>
          Remaining:{' '}
          <Text style={{ color: isAtOrExceeded ? '#EF4444' : '#38BDF8', fontWeight: '600' }}>
            {formattedRemaining}
          </Text>
        </Text>
      </View>
    </View>
  );
}
