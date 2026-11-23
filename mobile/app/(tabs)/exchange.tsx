import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator
} from 'react-native';
import { Input } from '../../src/components/common/Input';
import { Button } from '../../src/components/common/Button';
import { useWalletQuery } from '../../src/hooks/use-wallet';
import {
  useExchangeQuoteMutation,
  useExecuteExchangeMutation
} from '../../src/hooks/use-exchange';
import { validateExchangeInput } from '../../src/utils/validation';
import { formatMinorUnits } from '../../src/utils/money';
import { computeQuoteExpiry, QuoteExpiryStatus } from '../../src/utils/quote-expiry';
import { idempotencyManager } from '../../src/utils/idempotency';
import {
  ExchangeQuoteResponseDto,
  ExecuteExchangeResponseDto
} from '../../src/types/exchange.types';
import { useKycStatusQuery } from '../../src/hooks/use-kyc';
import { useRouter } from 'expo-router';
import { CurrencyCode } from '../../src/types/money.types';

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP'];

export default function ExchangeScreen() {
  const router = useRouter();
  const [fromCurrency, setFromCurrency] = useState('USD');
  const [toCurrency, setToCurrency] = useState('EUR');
  const [amountInput, setAmountInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [kycErrorDetails, setKycErrorDetails] = useState<string | null>(null);

  // Authoritative server quote & execution state
  const [activeQuote, setActiveQuote] = useState<ExchangeQuoteResponseDto | null>(null);
  const [expiryStatus, setExpiryStatus] = useState<QuoteExpiryStatus | null>(null);
  const [successResult, setSuccessResult] = useState<ExecuteExchangeResponseDto | null>(null);

  // Queries & Mutations
  const { data: wallet } = useWalletQuery();
  const { data: kycData } = useKycStatusQuery();
  const quoteMutation = useExchangeQuoteMutation();
  const exchangeMutation = useExecuteExchangeMutation();

  const kycLimits = kycData?.limits?.[fromCurrency as CurrencyCode];

  // Find source wallet balance
  const sourceBalanceObj = wallet?.balances?.find(
    (b) => b.currency.toUpperCase() === fromCurrency.toUpperCase()
  );
  const sourceBalanceFormatted = sourceBalanceObj
    ? formatMinorUnits(sourceBalanceObj.amountCents, fromCurrency)
    : `0.00 ${fromCurrency}`;

  // Live Server-Timestamp Countdown
  useEffect(() => {
    if (!activeQuote) {
      setExpiryStatus(null);
      return;
    }

    const updateStatus = () => {
      const status = computeQuoteExpiry(activeQuote.expiresAt);
      setExpiryStatus(status);
    };

    updateStatus();
    const interval = setInterval(updateStatus, 1000);
    return () => clearInterval(interval);
  }, [activeQuote]);

  // Swap Currencies
  const handleSwap = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
    setActiveQuote(null);
    setApiError(null);
    setKycErrorDetails(null);
    setValidationError(null);
  };

  // 1. Request FX Quote
  const handleGetQuote = async () => {
    setValidationError(null);
    setApiError(null);
    setKycErrorDetails(null);

    const validation = validateExchangeInput(amountInput, fromCurrency, toCurrency);
    if (!validation.valid || !validation.amountCents) {
      setValidationError(validation.error || 'Invalid amount');
      return;
    }

    try {
      const quote = await quoteMutation.mutateAsync({
        fromCurrency,
        toCurrency,
        sourceAmountCents: validation.amountCents.toString()
      });
      setActiveQuote(quote);
    } catch (err: any) {
      setApiError(err.message || 'Failed to retrieve exchange quote');
    }
  };

  // 2. Execute Exchange
  const handleExecuteExchange = async () => {
    if (!activeQuote) return;

    // Reject client-side if quote has expired locally
    if (expiryStatus?.isExpired) {
      setApiError('Exchange quote has expired. Please request a fresh quote.');
      return;
    }

    setApiError(null);
    setKycErrorDetails(null);

    // Cryptographic Idempotency Key (Preserved across ambiguous retries)
    const idempotencyKey = idempotencyManager.getOrCreateKey('exchange_operation');

    try {
      const result = await exchangeMutation.mutateAsync({
        dto: { quoteId: activeQuote.quoteId },
        idempotencyKey
      });

      // Success: retire idempotency key and clear active quote
      idempotencyManager.clearKey('exchange_operation');
      setActiveQuote(null);
      setSuccessResult(result);
    } catch (err: any) {
      // Check for KYC Limit Exceeded
      if (err.statusCode === 422 || err.code === 'KYC_LIMIT_EXCEEDED') {
        setKycErrorDetails(
          err.message || 'Transaction exceeds your KYC limit. Please verify your account for higher limits.'
        );
      } else if (err.statusCode === 400 && String(err.message).includes('expired')) {
        setApiError('Exchange quote has expired on the server. Please request a fresh quote.');
        setActiveQuote(null);
        idempotencyManager.clearKey('exchange_operation');
      } else {
        // Ambiguous failure: keep idempotency key intact for safe user retry
        setApiError(err.message || 'Exchange failed. You can safely retry.');
      }
    }
  };

  const handleReset = () => {
    idempotencyManager.clearKey('exchange_operation');
    setAmountInput('');
    setActiveQuote(null);
    setSuccessResult(null);
    setApiError(null);
    setKycErrorDetails(null);
    setValidationError(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#0B0F19' }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={{ marginBottom: 20 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '700' }}>
              Currency Exchange
            </Text>
            <Text style={{ color: '#94A3B8', fontSize: 14, marginTop: 4 }}>
              Instant conversion with double-entry ledger guarantee
            </Text>
          </View>

          {successResult ? (
            /* Success View */
            <View
              style={{
                backgroundColor: '#1E293B',
                borderRadius: 16,
                padding: 24,
                alignItems: 'center',
                borderWidth: 1,
                borderColor: '#10B98140'
              }}
            >
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: '#10B98120',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 16
                }}
              >
                <Text style={{ color: '#10B981', fontSize: 32, fontWeight: 'bold' }}>✓</Text>
              </View>
              <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginBottom: 8 }}>
                Conversion Completed!
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 14, textAlign: 'center', marginBottom: 24 }}>
                Your balances have been updated automatically across both currencies.
              </Text>

              {/* Conversion Details */}
              <View
                style={{
                  backgroundColor: '#0F172A',
                  borderRadius: 12,
                  padding: 16,
                  width: '100%',
                  marginBottom: 24
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 13 }}>You Exchanged</Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                    {formatMinorUnits(successResult.debitedCents, successResult.fromCurrency)}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 13 }}>You Received</Text>
                  <Text style={{ color: '#10B981', fontSize: 15, fontWeight: '700' }}>
                    {formatMinorUnits(successResult.creditedCents, successResult.toCurrency)}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 13 }}>Platform Fee</Text>
                  <Text style={{ color: '#64748B', fontSize: 13 }}>
                    {formatMinorUnits(successResult.feeCents, successResult.fromCurrency)}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 13 }}>Effective Rate</Text>
                  <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '500' }}>
                    1 {successResult.fromCurrency} = {successResult.rate} {successResult.toCurrency}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: '#94A3B8', fontSize: 13 }}>Reference</Text>
                  <Text style={{ color: '#64748B', fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }}>
                    {successResult.exchangeId}
                  </Text>
                </View>
              </View>

              <Button
                title="Make Another Exchange"
                onPress={handleReset}
                style={{ width: '100%' }}
              />
            </View>
          ) : (
            /* Exchange Input & Quote Form */
            <View>
              {/* Source Currency Selector & Available Balance */}
              <View style={{ marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 14, fontWeight: '500' }}>
                    You Send
                  </Text>
                  <Text style={{ color: '#64748B', fontSize: 13 }}>
                    Available: {sourceBalanceFormatted}
                  </Text>
                </View>

                {/* Source Currency Tabs */}
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  {SUPPORTED_CURRENCIES.map((curr) => {
                    const isSelected = fromCurrency === curr;
                    return (
                      <TouchableOpacity
                        key={curr}
                        accessibilityRole="button"
                        accessibilityLabel={`Send currency ${curr}`}
                        onPress={() => {
                          setFromCurrency(curr);
                          if (toCurrency === curr) {
                            // Switch destination to different currency
                            const alt = SUPPORTED_CURRENCIES.find((c) => c !== curr) || 'EUR';
                            setToCurrency(alt);
                          }
                          setActiveQuote(null);
                        }}
                        style={{
                          flex: 1,
                          paddingVertical: 10,
                          borderRadius: 8,
                          backgroundColor: isSelected ? '#3B82F6' : '#1E293B',
                          alignItems: 'center',
                          borderWidth: 1,
                          borderColor: isSelected ? '#60A5FA' : '#334155'
                        }}
                      >
                        <Text style={{ color: isSelected ? '#FFFFFF' : '#94A3B8', fontWeight: '700' }}>
                          {curr}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Informational KYC Daily Limit Indicator */}
                {kycLimits && (
                  <View
                    style={{
                      backgroundColor: '#1E293B',
                      borderRadius: 10,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      marginBottom: 12,
                      borderWidth: 1,
                      borderColor: '#334155',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <Text style={{ color: '#94A3B8', fontSize: 12 }}>
                      Daily Limit: <Text style={{ color: '#E2E8F0', fontWeight: '600' }}>{kycLimits.formattedRemainingDaily || 'Available'}</Text> remaining
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="View full KYC limits"
                      onPress={() => router.push('/(tabs)/profile')}
                    >
                      <Text style={{ color: '#38BDF8', fontSize: 12, fontWeight: '600' }}>View Limits →</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Amount Input */}
                <Input
                  label={`Amount to Exchange (${fromCurrency})`}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                  value={amountInput}
                  onChangeText={(val) => {
                    setAmountInput(val);
                    if (validationError) setValidationError(null);
                    if (apiError) setApiError(null);
                    if (kycErrorDetails) setKycErrorDetails(null);
                    setActiveQuote(null);
                  }}
                  error={validationError || undefined}
                />
              </View>

              {/* Swap Button */}
              <View style={{ alignItems: 'center', marginVertical: 4 }}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Swap currencies"
                  onPress={handleSwap}
                  style={{
                    backgroundColor: '#1E293B',
                    paddingVertical: 8,
                    paddingHorizontal: 16,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: '#3B82F6'
                  }}
                >
                  <Text style={{ color: '#3B82F6', fontSize: 14, fontWeight: '700' }}>
                    ⇅ Swap Currencies
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Destination Currency Selector */}
              <View style={{ marginTop: 12, marginBottom: 24 }}>
                <Text style={{ color: '#94A3B8', fontSize: 14, fontWeight: '500', marginBottom: 8 }}>
                  You Receive
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {SUPPORTED_CURRENCIES.map((curr) => {
                    const isSelected = toCurrency === curr;
                    const isDisabled = fromCurrency === curr;
                    return (
                      <TouchableOpacity
                        key={curr}
                        accessibilityRole="button"
                        accessibilityLabel={`Receive currency ${curr}`}
                        disabled={isDisabled}
                        onPress={() => {
                          setToCurrency(curr);
                          setActiveQuote(null);
                        }}
                        style={{
                          flex: 1,
                          paddingVertical: 10,
                          borderRadius: 8,
                          backgroundColor: isSelected ? '#10B981' : isDisabled ? '#0F172A' : '#1E293B',
                          alignItems: 'center',
                          borderWidth: 1,
                          borderColor: isSelected ? '#34D399' : isDisabled ? '#1E293B' : '#334155',
                          opacity: isDisabled ? 0.4 : 1
                        }}
                      >
                        <Text style={{ color: isSelected ? '#FFFFFF' : '#94A3B8', fontWeight: '700' }}>
                          {curr}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Authoritative Quote Card */}
              {activeQuote && (
                <View
                  accessibilityRole="summary"
                  accessibilityLabel="Authoritative Exchange Quote"
                  style={{
                    backgroundColor: '#1E293B',
                    borderRadius: 16,
                    padding: 20,
                    marginBottom: 24,
                    borderWidth: 1,
                    borderColor: expiryStatus?.isExpired
                      ? '#EF4444'
                      : expiryStatus?.isExpiringSoon
                      ? '#F59E0B'
                      : '#3B82F6'
                  }}
                >
                  {/* Countdown Header */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>
                      Authoritative Quote
                    </Text>

                    <View
                      style={{
                        backgroundColor: expiryStatus?.isExpired
                          ? '#EF444420'
                          : expiryStatus?.isExpiringSoon
                          ? '#F59E0B20'
                          : '#10B98120',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: expiryStatus?.isExpired
                          ? '#EF444440'
                          : expiryStatus?.isExpiringSoon
                          ? '#F59E0B40'
                          : '#10B98140'
                      }}
                    >
                      <Text
                        style={{
                          color: expiryStatus?.isExpired
                            ? '#EF4444'
                            : expiryStatus?.isExpiringSoon
                            ? '#F59E0B'
                            : '#10B981',
                          fontSize: 12,
                          fontWeight: '700'
                        }}
                      >
                        {expiryStatus?.isExpired
                          ? 'EXPIRED'
                          : `Expires in ${expiryStatus?.formattedCountdown}`}
                      </Text>
                    </View>
                  </View>

                  {/* Authoritative Financial Values */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 14 }}>Source Amount</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                      {formatMinorUnits(activeQuote.sourceAmountCents, activeQuote.fromCurrency)}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 14 }}>Guaranteed Rate</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                      1 {activeQuote.fromCurrency} = {activeQuote.rate} {activeQuote.toCurrency}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 14 }}>Platform Fee (0.5%)</Text>
                    <Text style={{ color: '#94A3B8', fontSize: 14 }}>
                      {formatMinorUnits(activeQuote.feeCents, activeQuote.fromCurrency)}
                    </Text>
                  </View>

                  <View
                    style={{
                      height: 1,
                      backgroundColor: '#334155',
                      marginVertical: 12
                    }}
                  />

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }}>You Receive</Text>
                    <Text style={{ color: '#10B981', fontSize: 20, fontWeight: '800' }}>
                      {formatMinorUnits(activeQuote.targetAmountCents, activeQuote.toCurrency)}
                    </Text>
                  </View>
                </View>
              )}

              {/* KYC Limit Exceeded Alert */}
              {kycErrorDetails && (
                <View
                  accessibilityLiveRegion="assertive"
                  style={{
                    backgroundColor: '#EF444420',
                    borderWidth: 1,
                    borderColor: '#EF4444',
                    borderRadius: 12,
                    padding: 16,
                    marginBottom: 20
                  }}
                >
                  <Text style={{ color: '#EF4444', fontSize: 14, fontWeight: '700', marginBottom: 4 }}>
                    KYC Transaction Limit Exceeded
                  </Text>
                  <Text style={{ color: '#FCA5A5', fontSize: 13, lineHeight: 18 }}>
                    {kycErrorDetails}
                  </Text>
                </View>
              )}

              {/* API Error Banner */}
              {apiError && !kycErrorDetails && (
                <View
                  accessibilityLiveRegion="assertive"
                  style={{
                    backgroundColor: '#EF444415',
                    borderWidth: 1,
                    borderColor: '#EF4444',
                    borderRadius: 12,
                    padding: 14,
                    marginBottom: 20
                  }}
                >
                  <Text style={{ color: '#EF4444', fontSize: 14, fontWeight: '600' }}>
                    {apiError}
                  </Text>
                  <Text style={{ color: '#94A3B8', fontSize: 12, marginTop: 4 }}>
                    Idempotency is preserved for ambiguous network requests.
                  </Text>
                </View>
              )}

              {/* Primary Action Button */}
              {!activeQuote ? (
                <Button
                  title="Get FX Quote"
                  isLoading={quoteMutation.isPending}
                  onPress={handleGetQuote}
                  style={{ width: '100%', marginBottom: 12 }}
                />
              ) : expiryStatus?.isExpired ? (
                <Button
                  title="Quote Expired • Request Fresh Quote"
                  variant="outline"
                  isLoading={quoteMutation.isPending}
                  onPress={handleGetQuote}
                  style={{ width: '100%', marginBottom: 12 }}
                />
              ) : (
                <View style={{ gap: 12 }}>
                  <Button
                    title="Confirm & Convert"
                    isLoading={exchangeMutation.isPending}
                    onPress={handleExecuteExchange}
                    style={{ width: '100%', backgroundColor: '#10B981' }}
                  />
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setActiveQuote(null)}
                    style={{ width: '100%' }}
                  />
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
