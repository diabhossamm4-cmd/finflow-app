import React, { useState, useEffect } from 'react';
import {
  Keyboard,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Input } from '../../src/components/common/Input';
import { Button } from '../../src/components/common/Button';
import { Success3DBadge } from '../../src/components/common/Success3DBadge';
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

const SUPPORTED_CURRENCIES: { code: string; symbol: string; name: string }[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'Pound' },
  { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound' }
];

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

  // 3D Animated Swap Rotation
  const swapRotation = useSharedValue(0);
  const swapAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ rotate: `${swapRotation.value}deg` }]
    };
  });

  // Swap Currencies
  const handleSwap = () => {
    swapRotation.value = withSpring(swapRotation.value + 180, { damping: 13, stiffness: 140 });
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
    setActiveQuote(null);
    setApiError(null);
    setKycErrorDetails(null);
    setValidationError(null);
  };

  // 1. Request FX Quote
  const handleGetQuote = async () => {
    Keyboard.dismiss();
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

    if (expiryStatus?.isExpired) {
      setApiError('Exchange quote has expired. Please request a fresh quote.');
      return;
    }

    setApiError(null);
    setKycErrorDetails(null);

    const idempotencyKey = idempotencyManager.getOrCreateKey('exchange_operation');

    try {
      const result = await exchangeMutation.mutateAsync({
        dto: { quoteId: activeQuote.quoteId },
        idempotencyKey
      });

      idempotencyManager.clearKey('exchange_operation');
      setActiveQuote(null);
      setSuccessResult(result);
    } catch (err: any) {
      if (err.statusCode === 422 || err.code === 'KYC_LIMIT_EXCEEDED') {
        setKycErrorDetails(
          err.message || 'Transaction exceeds your KYC limit. Please verify your account for higher limits.'
        );
      } else if (err.statusCode === 400 && String(err.message).includes('expired')) {
        setApiError('Exchange quote has expired on the server. Please request a fresh quote.');
        setActiveQuote(null);
        idempotencyManager.clearKey('exchange_operation');
      } else {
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
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="p-4 sm:px-6 md:px-8 pb-14 max-w-4xl mx-auto w-full"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View className="mb-5 px-1">
            <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight">
              Currency Exchange
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
              Real-time multi-currency conversion with guaranteed rate lock
            </Text>
          </View>

          {successResult ? (
            /* Success View */
            <View
              key="exchange-success"
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 items-center border border-emerald-500/30 shadow-sm"
            >
              {/* 3D Success Animated Badge */}
              <Success3DBadge size={74} icon="checkmark" color="#10B981" />
              <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight mb-1 text-center">
                Conversion Completed!
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mb-6 max-w-xs font-medium">
                Your balances have been credited and updated atomically across both currencies.
              </Text>

              {/* Conversion Details */}
              <View className="bg-slate-50 dark:bg-slate-950/80 rounded-2xl p-4.5 w-full mb-6 border border-slate-200 dark:border-slate-800">
                <View className="flex-row justify-between mb-3">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">You Exchanged</Text>
                  <Text className="text-slate-900 dark:text-white text-xs font-bold">
                    {formatMinorUnits(successResult.debitedCents, successResult.fromCurrency)}
                  </Text>
                </View>
                <View className="flex-row justify-between mb-3">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">You Received</Text>
                  <Text className="text-emerald-600 dark:text-emerald-400 text-sm font-extrabold">
                    {formatMinorUnits(successResult.creditedCents, successResult.toCurrency)}
                  </Text>
                </View>
                <View className="flex-row justify-between mb-3">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Platform Fee</Text>
                  <Text className="text-slate-500 text-xs font-semibold">
                    {formatMinorUnits(successResult.feeCents, successResult.fromCurrency)}
                  </Text>
                </View>
                <View className="flex-row justify-between mb-3">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Guaranteed Rate</Text>
                  <Text className="text-slate-800 dark:text-slate-200 text-xs font-bold">
                    1 {successResult.fromCurrency} = {successResult.rate} {successResult.toCurrency}
                  </Text>
                </View>
                <View className="flex-row justify-between pt-2.5 border-t border-slate-200 dark:border-slate-800">
                  <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Reference ID</Text>
                  <Text className="text-slate-500 text-[11px] font-mono">
                    {successResult.exchangeId.slice(0, 16)}...
                  </Text>
                </View>
              </View>

              <Button
                title="Make Another Conversion"
                onPress={handleReset}
                className="w-full"
              />
            </View>
          ) : (
            /* Exchange Converter Widget */
            <View key="exchange-form">
              {/* You Send Container */}
              <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 mb-2 shadow-sm">
                <View className="flex-row justify-between items-center mb-3">
                  <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
                    You Send
                  </Text>
                  <Text className="text-slate-400 dark:text-slate-500 text-xs font-medium">
                    Available: {sourceBalanceFormatted}
                  </Text>
                </View>

                {/* Source Currency Tabs */}
                <View className="flex-row gap-2 mb-4">
                  {SUPPORTED_CURRENCIES.map((curr) => {
                    const isSelected = fromCurrency === curr.code;
                    return (
                      <TouchableOpacity
                        key={curr.code}
                        accessibilityRole="button"
                        accessibilityLabel={`Send currency ${curr.code}`}
                        onPress={() => {
                          setFromCurrency(curr.code);
                          if (toCurrency === curr.code) {
                            const alt = SUPPORTED_CURRENCIES.find((c) => c.code !== curr.code)?.code || 'EUR';
                            setToCurrency(alt);
                          }
                          setActiveQuote(null);
                        }}
                        className={`flex-1 py-2.5 rounded-xl border items-center ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 active:bg-slate-100'
                        }`}
                      >
                        <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-700 dark:text-slate-400'}`}>
                          {curr.code}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Amount Input */}
                <Input
                  label={`Amount to Convert (${fromCurrency})`}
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
                  className="text-2xl font-black text-slate-900 dark:text-white"
                />
              </View>

              {/* Central Floating Swap Button */}
              <View className="items-center -my-3 z-10">
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Swap currencies"
                  onPress={handleSwap}
                  className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 border border-indigo-500/40 border-b-4 border-b-indigo-700/60 items-center justify-center shadow-lg active:opacity-75"
                >
                  <Animated.View style={swapAnimatedStyle}>
                    <Ionicons name="swap-vertical" size={22} color="#6366F1" />
                  </Animated.View>
                </TouchableOpacity>
              </View>

              {/* You Receive Container */}
              <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 mb-6 shadow-sm">
                <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-3">
                  You Receive
                </Text>

                {/* Destination Currency Selector */}
                <View className="flex-row gap-2">
                  {SUPPORTED_CURRENCIES.map((curr) => {
                    const isSelected = toCurrency === curr.code;
                    const isDisabled = fromCurrency === curr.code;
                    return (
                      <TouchableOpacity
                        key={curr.code}
                        accessibilityRole="button"
                        accessibilityLabel={`Receive currency ${curr.code}`}
                        disabled={isDisabled}
                        onPress={() => {
                          setToCurrency(curr.code);
                          setActiveQuote(null);
                        }}
                        className={`flex-1 py-2.5 rounded-xl border items-center ${
                          isSelected
                            ? 'bg-emerald-600 border-emerald-600'
                            : isDisabled
                            ? 'bg-slate-100 dark:bg-slate-950 border-slate-200 dark:border-slate-900 opacity-40'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 active:bg-slate-100'
                        }`}
                      >
                        <Text className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-700 dark:text-slate-400'}`}>
                          {curr.code}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Informational KYC Daily Limit Indicator */}
              {kycLimits && (
                <View className="bg-white dark:bg-slate-900/90 rounded-2xl px-4 py-3 mb-5 border border-slate-200 dark:border-slate-800 flex-row justify-between items-center shadow-sm">
                  <View className="flex-row items-center flex-1 mr-2">
                    <Ionicons name="speedometer-outline" size={16} color="#6366F1" style={{ marginRight: 8 }} />
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
                      Daily Limit: <Text className="text-slate-900 dark:text-slate-100 font-bold">{kycLimits.formattedRemainingDaily || 'Available'}</Text>
                    </Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="View full KYC limits"
                    onPress={() => router.push('/(tabs)/profile')}
                  >
                    <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">Limits →</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Authoritative Quote Card */}
              {activeQuote && (
                <View
                  accessibilityRole="summary"
                  accessibilityLabel="Authoritative Exchange Quote"
                  className={`bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 mb-6 border shadow-sm ${
                    expiryStatus?.isExpired
                      ? 'border-rose-500/80 bg-rose-50/50 dark:bg-rose-500/5'
                      : expiryStatus?.isExpiringSoon
                      ? 'border-amber-500/80 bg-amber-50/50 dark:bg-amber-500/5'
                      : 'border-indigo-500/40 dark:border-indigo-500/50'
                  }`}
                >
                  {/* Countdown Header */}
                  <View className="flex-row justify-between items-center mb-4">
                    <Text className="text-slate-900 dark:text-white text-base font-extrabold tracking-tight">
                      Authoritative Quote
                    </Text>

                    <View
                      className={`flex-row items-center px-3 py-1 rounded-full border ${
                        expiryStatus?.isExpired
                          ? 'bg-rose-500/10 border-rose-500/30'
                          : expiryStatus?.isExpiringSoon
                          ? 'bg-amber-500/10 border-amber-500/30'
                          : 'bg-emerald-500/10 border-emerald-500/30'
                      }`}
                    >
                      <Ionicons
                        name="timer-outline"
                        size={12}
                        color={
                          expiryStatus?.isExpired
                            ? '#F43F5E'
                            : expiryStatus?.isExpiringSoon
                            ? '#F59E0B'
                            : '#10B981'
                        }
                        style={{ marginRight: 4 }}
                      />
                      <Text
                        className={`text-xs font-black uppercase ${
                          expiryStatus?.isExpired
                            ? 'text-rose-600 dark:text-rose-400'
                            : expiryStatus?.isExpiringSoon
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {expiryStatus?.isExpired
                          ? 'EXPIRED'
                          : `Expires in ${expiryStatus?.formattedCountdown}`}
                      </Text>
                    </View>
                  </View>

                  {/* Financial Values */}
                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Source Amount</Text>
                    <Text className="text-slate-900 dark:text-white text-xs font-bold">
                      {formatMinorUnits(activeQuote.sourceAmountCents, activeQuote.fromCurrency)}
                    </Text>
                  </View>

                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Guaranteed FX Rate</Text>
                    <Text className="text-slate-800 dark:text-slate-200 text-xs font-bold">
                      1 {activeQuote.fromCurrency} = {activeQuote.rate} {activeQuote.toCurrency}
                    </Text>
                  </View>

                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Platform Fee (0.5%)</Text>
                    <Text className="text-slate-400 dark:text-slate-500 text-xs font-medium">
                      {formatMinorUnits(activeQuote.feeCents, activeQuote.fromCurrency)}
                    </Text>
                  </View>

                  <View className="h-[1px] bg-slate-200 dark:bg-slate-800 my-3" />

                  <View className="flex-row justify-between items-center">
                    <Text className="text-slate-900 dark:text-white text-sm font-extrabold">You Receive</Text>
                    <Text className="text-emerald-600 dark:text-emerald-400 text-2xl font-black">
                      {formatMinorUnits(activeQuote.targetAmountCents, activeQuote.toCurrency)}
                    </Text>
                  </View>
                </View>
              )}

              {/* KYC Limit Exceeded Alert */}
              {kycErrorDetails && (
                <View
                  accessibilityLiveRegion="assertive"
                  className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 mb-5"
                >
                  <Text className="text-rose-500 dark:text-rose-400 text-sm font-bold mb-1">
                    KYC Transaction Limit Exceeded
                  </Text>
                  <Text className="text-rose-600 dark:text-rose-300 text-xs leading-relaxed font-medium">
                    {kycErrorDetails}
                  </Text>
                </View>
              )}

              {/* API Error Banner */}
              {apiError && !kycErrorDetails && (
                <View
                  accessibilityLiveRegion="assertive"
                  className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-5"
                >
                  <Text className="text-rose-500 dark:text-rose-400 text-xs font-bold">
                    {apiError}
                  </Text>
                  <Text className="text-slate-400 text-[11px] mt-1 font-medium">
                    Idempotency is preserved for ambiguous network requests.
                  </Text>
                </View>
              )}

              {/* Primary Action Button */}
              {!activeQuote ? (
                <Button
                  key="get-quote-btn"
                  title="Get Guaranteed Quote"
                  isLoading={quoteMutation.isPending}
                  onPress={handleGetQuote}
                  className="w-full mb-4"
                />
              ) : expiryStatus?.isExpired ? (
                <Button
                  key="expired-quote-btn"
                  title="Quote Expired • Request Fresh Quote"
                  variant="outline"
                  isLoading={quoteMutation.isPending}
                  onPress={handleGetQuote}
                  className="w-full mb-4"
                />
              ) : (
                <View key="confirm-convert-actions" className="gap-3 mb-4">
                  <Button
                    title="Confirm & Convert"
                    variant="primary"
                    isLoading={exchangeMutation.isPending}
                    onPress={handleExecuteExchange}
                    className="w-full bg-emerald-600 active:bg-emerald-700"
                  />
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setActiveQuote(null)}
                    className="w-full"
                  />
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
