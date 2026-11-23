import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Alert
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../src/stores/auth-store';
import { usePreferencesStore } from '../../src/stores/preferences-store';
import { useWalletQuery } from '../../src/hooks/use-wallet';
import { BalanceCard } from '../../src/components/wallet/BalanceCard';
import { AddMoneyModal } from '../../src/components/wallet/AddMoneyModal';
import { Button } from '../../src/components/common/Button';

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP'];

export default function DashboardScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { activeCurrency } = usePreferencesStore();

  const [addMoneyVisible, setAddMoneyVisible] = useState(false);
  const [selectedCurrencyForDeposit, setSelectedCurrencyForDeposit] = useState<string>('USD');

  // TanStack Query for wallet state (Single source of financial truth)
  const {
    data: wallet,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching
  } = useWalletQuery();

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const openDeposit = (currency = 'USD') => {
    setSelectedCurrencyForDeposit(currency);
    setAddMoneyVisible(true);
  };

  // Find primary balance or fallback to USD / first available
  const balances = wallet?.balances || [];
  const primaryCurrency = activeCurrency || 'USD';
  const primaryBalance = balances.find((b) => b.currency.toUpperCase() === primaryCurrency) ||
    balances.find((b) => b.currency.toUpperCase() === 'USD') || {
      currency: primaryCurrency,
      amountCents: '0',
      formatted: '0.00'
    };

  // Currencies list
  const secondaryBalances = SUPPORTED_CURRENCIES.map((curr) => {
    const existing = balances.find((b) => b.currency.toUpperCase() === curr);
    return existing || {
      currency: curr,
      amountCents: '0',
      formatted: '0.00'
    };
  });

  return (
    <View style={{ flex: 1, backgroundColor: '#0B0F19' }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => { refetch(); }}
            tintColor="#3B82F6"
            colors={['#3B82F6']}
          />
        }
      >
        {/* Top Header: Greeting, KYC Badge & Logout */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 24,
            paddingTop: 8
          }}
        >
          <View>
            <Text style={{ color: '#94A3B8', fontSize: 14 }}>
              Welcome back,
            </Text>
            <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700' }}>
              {user?.fullName || 'FinFlow User'}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {/* KYC Status Pill (Navigates to Profile & KYC Limits) */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="View KYC verification status and limits"
              onPress={() => router.push('/(tabs)/profile')}
              style={{
                backgroundColor: user?.kycStatus === 'VERIFIED' ? '#10B98120' : '#F59E0B20',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: user?.kycStatus === 'VERIFIED' ? '#10B98140' : '#F59E0B40'
              }}
            >
              <Text
                style={{
                  color: user?.kycStatus === 'VERIFIED' ? '#10B981' : '#F59E0B',
                  fontSize: 12,
                  fontWeight: '700'
                }}
              >
                {user?.kycStatus === 'VERIFIED' ? '✓ VERIFIED' : '⚠ UNVERIFIED'}
              </Text>
            </TouchableOpacity>

            {/* Logout Button */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Log out of FinFlow"
              onPress={handleLogout}
              style={{
                backgroundColor: '#1E293B',
                paddingVertical: 6,
                paddingHorizontal: 12,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#334155'
              }}
            >
              <Text style={{ color: '#EF4444', fontSize: 13, fontWeight: '600' }}>
                Logout
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Unverified Limit Upgrade Callout Banner */}
        {user?.kycStatus !== 'VERIFIED' && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Upgrade your daily transfer limit to $10,000"
            onPress={() => router.push('/(tabs)/profile')}
            style={{
              backgroundColor: '#1E293B',
              borderRadius: 12,
              padding: 14,
              marginBottom: 20,
              borderWidth: 1,
              borderColor: '#F59E0B40',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={{ color: '#FCD34D', fontSize: 13, fontWeight: '700' }}>
                Upgrade Your Daily Limit
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 12, marginTop: 2 }}>
                Tier 1 is limited to $1,000/day. Complete identity verification to unlock $10,000.
              </Text>
            </View>
            <Text style={{ color: '#3B82F6', fontSize: 13, fontWeight: '700' }}>Verify →</Text>
          </TouchableOpacity>
        )}

        {/* Loading State */}
        {isLoading && (
          <View
            accessibilityLiveRegion="polite"
            style={{
              padding: 40,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#1E293B',
              borderRadius: 16,
              marginBottom: 20
            }}
          >
            <ActivityIndicator size="large" color="#3B82F6" style={{ marginBottom: 12 }} />
            <Text style={{ color: '#94A3B8', fontSize: 14 }}>
              Loading multi-currency balances...
            </Text>
          </View>
        )}

        {/* Error State with Retry */}
        {isError && (
          <View
            accessibilityLiveRegion="assertive"
            style={{
              backgroundColor: '#EF444415',
              borderColor: '#EF4444',
              borderWidth: 1,
              borderRadius: 16,
              padding: 20,
              marginBottom: 20
            }}
          >
            <Text style={{ color: '#EF4444', fontSize: 16, fontWeight: '700', marginBottom: 6 }}>
              Failed to load wallet
            </Text>
            <Text style={{ color: '#94A3B8', fontSize: 13, marginBottom: 16 }}>
              {(error as any)?.message || 'Could not connect to the backend server. Please check your connection and retry.'}
            </Text>
            <Button
              title="Retry Wallet Load"
              variant="outline"
              onPress={() => refetch()}
            />
          </View>
        )}

        {/* Wallet Content (when loaded or refetching) */}
        {!isLoading && !isError && (
          <>
            {/* Primary Currency Card */}
            <BalanceCard
              currency={primaryBalance.currency}
              amountCents={primaryBalance.amountCents}
              formatted={primaryBalance.formatted}
              isPrimary={true}
              onAddMoney={() => openDeposit(primaryBalance.currency)}
            />

            {/* Quick Actions */}
            <View style={{ marginBottom: 24 }}>
              <Text style={{ color: '#94A3B8', fontSize: 14, fontWeight: '600', marginBottom: 12 }}>
                Quick Actions
              </Text>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Add Money"
                  onPress={() => openDeposit(primaryCurrency)}
                  style={{
                    flex: 1,
                    backgroundColor: '#1E293B',
                    padding: 16,
                    borderRadius: 12,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: '#3B82F6'
                  }}
                >
                  <Text style={{ color: '#3B82F6', fontSize: 20, fontWeight: 'bold', marginBottom: 4 }}>
                    +
                  </Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                    Add Money
                  </Text>
                </TouchableOpacity>

                <View
                  style={{
                    flex: 1,
                    backgroundColor: '#151D2C',
                    padding: 16,
                    borderRadius: 12,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: '#1E293B',
                    opacity: 0.6
                  }}
                >
                  <Text style={{ color: '#64748B', fontSize: 20, fontWeight: 'bold', marginBottom: 4 }}>
                    ↗
                  </Text>
                  <Text style={{ color: '#94A3B8', fontSize: 14, fontWeight: '600' }}>
                    Send
                  </Text>
                  <Text style={{ color: '#64748B', fontSize: 10, marginTop: 2 }}>
                    Coming Soon
                  </Text>
                </View>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Exchange Currencies"
                  onPress={() => router.push('/(tabs)/exchange')}
                  style={{
                    flex: 1,
                    backgroundColor: '#1E293B',
                    padding: 16,
                    borderRadius: 12,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: '#3B82F6'
                  }}
                >
                  <Text style={{ color: '#3B82F6', fontSize: 20, fontWeight: 'bold', marginBottom: 4 }}>
                    ⇄
                  </Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                    Exchange
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Multi-Currency Balances Section */}
            <View>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>
                  Multi-Currency Wallets
                </Text>
                <Text style={{ color: '#64748B', fontSize: 12 }}>
                  4 Currencies Supported
                </Text>
              </View>

              {secondaryBalances.map((bal) => (
                <BalanceCard
                  key={bal.currency}
                  currency={bal.currency}
                  amountCents={bal.amountCents}
                  formatted={bal.formatted}
                  isPrimary={false}
                  onAddMoney={() => openDeposit(bal.currency)}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {/* Add Money Deposit Modal */}
      <AddMoneyModal
        visible={addMoneyVisible}
        onClose={() => setAddMoneyVisible(false)}
        initialCurrency={selectedCurrencyForDeposit}
      />
    </View>
  );
}
