import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  RefreshControl,
  ActivityIndicator
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../src/stores/auth-store';
import { usePreferencesStore } from '../../src/stores/preferences-store';
import { useKycStatusQuery } from '../../src/hooks/use-kyc';
import { KycTierCard } from '../../src/components/kyc/KycTierCard';
import { KycLimitGauge } from '../../src/components/kyc/KycLimitGauge';
import { KycDocumentModal } from '../../src/components/kyc/KycDocumentModal';
import { CurrencyCode } from '../../src/types/money.types';
import { formatMinorUnits } from '../../src/utils/money';

const SUPPORTED_CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'EGP'];

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const {
    activeCurrency,
    setActiveCurrency,
    biometricsEnabled,
    setBiometricsEnabled
  } = usePreferencesStore();

  const [isVerificationModalVisible, setIsVerificationModalVisible] = useState(false);
  const [selectedLimitCurrency, setSelectedLimitCurrency] = useState<CurrencyCode>(activeCurrency || 'USD');

  const {
    data: kycData,
    isLoading: isKycLoading,
    isRefetching: isKycRefetching,
    refetch: refetchKyc
  } = useKycStatusQuery();

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  // Selected currency limits from backend response
  const currencyLimits = kycData?.limits?.[selectedLimitCurrency];

  const currentDailyUsageCents = currencyLimits?.currentDailyUsageCents || '0';
  const dailyLimitCents = currencyLimits?.dailyLimitCents || '0';
  const formattedDailyLimit = currencyLimits?.formattedDailyLimit || formatMinorUnits(dailyLimitCents, selectedLimitCurrency);
  const formattedDailyUsage = formatMinorUnits(currentDailyUsageCents, selectedLimitCurrency);
  const formattedRemainingDaily = currencyLimits?.formattedRemainingDaily || formatMinorUnits(
    BigInt(dailyLimitCents) > BigInt(currentDailyUsageCents)
      ? BigInt(dailyLimitCents) - BigInt(currentDailyUsageCents)
      : 0n,
    selectedLimitCurrency
  );

  const currentMonthlyUsageCents = currencyLimits?.currentMonthlyUsageCents || '0';
  const monthlyLimitCents = currencyLimits?.monthlyLimitCents || '0';
  const formattedMonthlyLimit = currencyLimits?.formattedMonthlyLimit || formatMinorUnits(monthlyLimitCents, selectedLimitCurrency);
  const formattedMonthlyUsage = formatMinorUnits(currentMonthlyUsageCents, selectedLimitCurrency);
  const formattedRemainingMonthly = currencyLimits?.formattedRemainingMonthly || formatMinorUnits(
    BigInt(monthlyLimitCents) > BigInt(currentMonthlyUsageCents)
      ? BigInt(monthlyLimitCents) - BigInt(currentMonthlyUsageCents)
      : 0n,
    selectedLimitCurrency
  );

  const formattedPerTx = currencyLimits?.formattedPerTransactionLimit || formatMinorUnits(
    currencyLimits?.perTransactionLimitCents || '0',
    selectedLimitCurrency
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#0B0F19' }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={isKycRefetching}
            onRefresh={() => { refetchKyc(); }}
            tintColor="#3B82F6"
            colors={['#3B82F6']}
          />
        }
      >
        {/* User Profile Identity Section */}
        <View
          style={{
            backgroundColor: '#1E293B',
            borderRadius: 16,
            padding: 20,
            marginBottom: 20,
            borderWidth: 1,
            borderColor: '#334155'
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: '#3B82F6',
                justifyContent: 'center',
                alignItems: 'center',
                marginRight: 16
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700' }}>
                {user?.fullName?.charAt(0)?.toUpperCase() || 'U'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>
                {user?.fullName || 'FinFlow User'}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>{user?.email}</Text>
            </View>
          </View>

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: '#334155',
              paddingTop: 12,
              flexDirection: 'row',
              justifyContent: 'space-between'
            }}
          >
            <View>
              <Text style={{ color: '#64748B', fontSize: 11, textTransform: 'uppercase' }}>Account ID</Text>
              <Text style={{ color: '#CBD5E1', fontSize: 12, fontFamily: 'monospace', marginTop: 2 }}>
                {user?.id ? `${user.id.slice(0, 8)}...${user.id.slice(-4)}` : 'N/A'}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: '#64748B', fontSize: 11, textTransform: 'uppercase' }}>Member Since</Text>
              <Text style={{ color: '#CBD5E1', fontSize: 12, marginTop: 2 }}>
                {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '2026'}
              </Text>
            </View>
          </View>
        </View>

        {/* KYC Verification & Tier Status Card */}
        {isKycLoading ? (
          <View style={{ padding: 24, alignItems: 'center' }}>
            <ActivityIndicator size="small" color="#3B82F6" />
            <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 8 }}>Loading verification status...</Text>
          </View>
        ) : (
          <KycTierCard
            tier={kycData?.tier || 'UNVERIFIED'}
            status={kycData?.status || user?.kycStatus || 'NOT_STARTED'}
            documentType={kycData?.documentType}
            documentRefMasked={kycData?.documentRefMasked}
            onOpenVerification={() => setIsVerificationModalVisible(true)}
          />
        )}

        {/* Transaction Limits Section */}
        <View style={{ marginBottom: 24 }}>
          <View style={{ marginBottom: 12 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>
              Transaction & Exchange Limits
            </Text>
            <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>
              Regulatory transfer & exchange ceilings applied in UTC calendar windows.
            </Text>
          </View>

          {/* Currency Switcher */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
            {SUPPORTED_CURRENCIES.map((curr) => {
              const isSelected = selectedLimitCurrency === curr;
              return (
                <TouchableOpacity
                  key={curr}
                  accessibilityRole="button"
                  accessibilityLabel={`View limits in ${curr}`}
                  onPress={() => setSelectedLimitCurrency(curr)}
                  style={{
                    flex: 1,
                    backgroundColor: isSelected ? '#1E3A8A' : '#1E293B',
                    paddingVertical: 8,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: isSelected ? '#3B82F6' : '#334155',
                    alignItems: 'center'
                  }}
                >
                  <Text
                    style={{
                      color: isSelected ? '#93C5FD' : '#94A3B8',
                      fontSize: 13,
                      fontWeight: '700'
                    }}
                  >
                    {curr}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Per-Transaction Limit Box */}
          <View
            style={{
              backgroundColor: '#1E293B',
              borderRadius: 12,
              padding: 16,
              borderWidth: 1,
              borderColor: '#334155',
              marginBottom: 12,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <View>
              <Text style={{ color: '#94A3B8', fontSize: 12, textTransform: 'uppercase' }}>
                Per-Transaction Limit
              </Text>
              <Text style={{ color: '#64748B', fontSize: 11, marginTop: 2 }}>
                Maximum amount per individual transfer or conversion
              </Text>
            </View>
            <Text style={{ color: '#F8FAFC', fontSize: 16, fontWeight: '700' }}>
              {formattedPerTx}
            </Text>
          </View>

          {/* Daily Limit Gauge (UI-only presentation) */}
          <KycLimitGauge
            label="Daily Transfer & Exchange Quota"
            usageCents={currentDailyUsageCents}
            limitCents={dailyLimitCents}
            formattedUsage={formattedDailyUsage}
            formattedLimit={formattedDailyLimit}
            formattedRemaining={formattedRemainingDaily}
            currency={selectedLimitCurrency}
          />

          {/* Monthly Limit Gauge (UI-only presentation) */}
          <KycLimitGauge
            label="Monthly Transfer & Exchange Quota"
            usageCents={currentMonthlyUsageCents}
            limitCents={monthlyLimitCents}
            formattedUsage={formattedMonthlyUsage}
            formattedLimit={formattedMonthlyLimit}
            formattedRemaining={formattedRemainingMonthly}
            currency={selectedLimitCurrency}
          />
        </View>

        {/* Security & Preferences Section */}
        <View
          style={{
            backgroundColor: '#1E293B',
            borderRadius: 16,
            padding: 20,
            marginBottom: 24,
            borderWidth: 1,
            borderColor: '#334155'
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginBottom: 16 }}>
            Security & Preferences
          </Text>

          {/* Biometrics Toggle */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingVertical: 8,
              borderBottomWidth: 1,
              borderBottomColor: '#334155'
            }}
          >
            <View style={{ flex: 1, marginRight: 16 }}>
              <Text style={{ color: '#E2E8F0', fontSize: 14, fontWeight: '600' }}>
                Biometric App Unlock
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 12, marginTop: 2 }}>
                Prompt Face ID / Fingerprint on application launch
              </Text>
            </View>
            <Switch
              value={biometricsEnabled}
              onValueChange={setBiometricsEnabled}
              trackColor={{ false: '#334155', true: '#2563EB' }}
              thumbColor={biometricsEnabled ? '#FFFFFF' : '#94A3B8'}
            />
          </View>

          {/* Primary Display Currency */}
          <View
            style={{
              paddingTop: 16
            }}
          >
            <Text style={{ color: '#E2E8F0', fontSize: 14, fontWeight: '600', marginBottom: 4 }}>
              Primary Display Currency
            </Text>
            <Text style={{ color: '#94A3B8', fontSize: 12, marginBottom: 12 }}>
              Default currency view for wallet balances
            </Text>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {SUPPORTED_CURRENCIES.map((curr) => {
                const isSelected = activeCurrency === curr;
                return (
                  <TouchableOpacity
                    key={curr}
                    accessibilityRole="button"
                    accessibilityLabel={`Set default display currency to ${curr}`}
                    onPress={() => setActiveCurrency(curr)}
                    style={{
                      flex: 1,
                      backgroundColor: isSelected ? '#1E3A8A' : '#0F172A',
                      paddingVertical: 8,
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
                        fontWeight: '700'
                      }}
                    >
                      {curr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Logout Button */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Log out of FinFlow"
          onPress={handleLogout}
          style={{
            backgroundColor: '#1E293B',
            borderRadius: 12,
            paddingVertical: 14,
            alignItems: 'center',
            borderWidth: 1,
            borderColor: '#EF444440'
          }}
        >
          <Text style={{ color: '#EF4444', fontSize: 15, fontWeight: '600' }}>
            Log Out of Account
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* KYC Document Submission Modal */}
      <KycDocumentModal
        visible={isVerificationModalVisible}
        onClose={() => setIsVerificationModalVisible(false)}
        onSuccess={() => refetchKyc()}
      />
    </View>
  );
}
