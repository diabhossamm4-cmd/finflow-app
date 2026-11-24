import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Modal,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTransferStore } from '../../src/stores/transfer-store';
import { useBeneficiariesQuery } from '../../src/hooks/use-beneficiaries';
import {
  useExecuteTransferMutation,
  useTransfersInfiniteQuery
} from '../../src/hooks/use-transfers';
import { useKycStatusQuery } from '../../src/hooks/use-kyc';
import { useRouter } from 'expo-router';
import { TransferForm } from '../../src/components/transfer/TransferForm';
import { TransferReviewSheet } from '../../src/components/transfer/TransferReviewSheet';
import { TransferReceiptModal } from '../../src/components/transfer/TransferReceiptModal';
import { BeneficiaryCard } from '../../src/components/beneficiary/BeneficiaryCard';
import { PinPad } from '../../src/components/security/PinPad';
import { formatMinorUnits } from '../../src/utils/money';
import { TransferDto } from '../../src/types/transfer.types';
import { AppError } from '../../src/types/api.types';

export default function TransferScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'send' | 'history'>('send');
  const [isReviewVisible, setIsReviewVisible] = useState(false);
  const [isPinModalVisible, setIsPinModalVisible] = useState(false);
  const [isRecipientPickerVisible, setIsRecipientPickerVisible] = useState(false);
  const [pinError, setPinError] = useState<string | undefined>(undefined);
  const [completedTransfer, setCompletedTransfer] = useState<TransferDto | null>(null);
  const [apiError, setApiError] = useState<AppError | null>(null);

  const {
    selectedBeneficiaryId,
    currency,
    amountCents,
    reference,
    acquireIdempotencyKey,
    resetTransfer,
    setSelectedBeneficiary
  } = useTransferStore();

  const { data: kycData } = useKycStatusQuery();
  const kycLimits = kycData?.limits?.[currency];

  const { data: beneficiaries = [] } = useBeneficiariesQuery();
  const selectedBeneficiary = beneficiaries.find((b) => b.id === selectedBeneficiaryId) || null;

  // Infinite Transfer History
  const {
    data: historyData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isHistoryLoading,
    isRefetching: isHistoryRefetching,
    refetch: refetchHistory
  } = useTransfersInfiniteQuery();

  const executeMutation = useExecuteTransferMutation();

  const allTransfers = historyData?.pages.flatMap((page) => page.transfers) || [];

  const handleOpenPin = () => {
    setIsReviewVisible(false);
    setPinError(undefined);
    setApiError(null);
    setIsPinModalVisible(true);
  };

  const handlePinComplete = async (pin: string) => {
    if (!selectedBeneficiary) return;

    setPinError(undefined);
    setApiError(null);

    const activeKey = acquireIdempotencyKey();

    try {
      const response = await executeMutation.mutateAsync({
        dto: {
          beneficiaryId: selectedBeneficiary.id,
          currency,
          amountCents: amountCents.toString(),
          pin,
          reference: reference.trim() || undefined
        },
        idempotencyKey: activeKey
      });

      setIsPinModalVisible(false);
      setCompletedTransfer(response.transfer);
      resetTransfer();
    } catch (err: any) {
      const appErr = err as AppError;
      setApiError(appErr);

      if (appErr.statusCode === 401 && String(appErr.message).includes('PIN')) {
        setPinError('Incorrect 4-digit PIN. Please re-enter.');
      } else {
        setIsPinModalVisible(false);
      }
    }
  };

  const handleDoneReceipt = () => {
    setCompletedTransfer(null);
    setActiveTab('history');
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      <View className="flex-1 px-4 sm:px-6 md:px-8 pt-3 max-w-4xl mx-auto w-full">
        {/* Title Header */}
        <View className="mb-4 px-1">
          <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight">
            Transfers & Payments
          </Text>
          <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
            Atomic peer-to-peer and bank wire execution
          </Text>
        </View>

        {/* Top Segmented Tab Control */}
        <View className="flex-row bg-slate-200/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-1 mb-5">
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Switch to send money"
            onPress={() => setActiveTab('send')}
            className={`flex-1 py-2.5 items-center rounded-xl transition-all ${
              activeTab === 'send' ? 'bg-indigo-600 shadow-sm' : 'bg-transparent'
            }`}
          >
            <View className="flex-row items-center">
              <Ionicons
                name="paper-plane"
                size={14}
                color={activeTab === 'send' ? '#FFFFFF' : '#64748B'}
                style={{ marginRight: 6 }}
              />
              <Text
                className={`text-xs font-bold ${
                  activeTab === 'send' ? 'text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Send Money
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Switch to transfer history"
            onPress={() => setActiveTab('history')}
            className={`flex-1 py-2.5 items-center rounded-xl transition-all ${
              activeTab === 'history' ? 'bg-indigo-600 shadow-sm' : 'bg-transparent'
            }`}
          >
            <View className="flex-row items-center">
              <Ionicons
                name="time"
                size={14}
                color={activeTab === 'history' ? '#FFFFFF' : '#64748B'}
                style={{ marginRight: 6 }}
              />
              <Text
                className={`text-xs font-bold ${
                  activeTab === 'history' ? 'text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Transfer History
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Tab 1: Send Money Wizard */}
        {activeTab === 'send' && (
          <View className="flex-1">
            {/* KYC Transaction Limit Exceeded Banner */}
            {apiError && (apiError.statusCode === 422 || apiError.code === 'KYC_LIMIT_EXCEEDED') && (
              <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 mb-4">
                <Text className="text-rose-500 dark:text-rose-400 text-sm font-bold mb-1">
                  ⚠️ KYC Transaction Limit Exceeded
                </Text>
                <Text className="text-rose-600 dark:text-rose-300 text-xs leading-relaxed font-medium">
                  {apiError.message}
                </Text>
                {apiError.details?.remainingCents !== undefined && (
                  <Text className="text-slate-900 dark:text-white text-xs font-bold mt-2">
                    Remaining Quota:{' '}
                    {formatMinorUnits(
                      String(apiError.details.remainingCents),
                      String(apiError.details.currency || currency)
                    )}
                  </Text>
                )}
              </View>
            )}

            {/* General / Network Error Alert */}
            {apiError &&
              apiError.code !== 'KYC_LIMIT_EXCEEDED' &&
              apiError.statusCode !== 401 && (
                <View
                  className={`border rounded-2xl p-3.5 mb-4 ${
                    apiError.isNetworkError
                      ? 'bg-amber-500/10 border-amber-500/30'
                      : 'bg-rose-500/10 border-rose-500/30'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      apiError.isNetworkError ? 'text-amber-500 dark:text-amber-400' : 'text-rose-500 dark:text-rose-400'
                    }`}
                  >
                    {apiError.isNetworkError ? 'Network Connection Lost' : 'Transfer Failed'}
                  </Text>
                  <Text className="text-slate-600 dark:text-slate-300 text-xs mt-1 font-medium">
                    {apiError.message}
                  </Text>
                  {apiError.isNetworkError && (
                    <Text className="text-slate-500 dark:text-slate-400 text-[11px] mt-1.5 font-medium">
                      Idempotency key is preserved. You can safely retry without duplicate deduction.
                    </Text>
                  )}
                </View>
              )}

            {/* Informational KYC Daily Limit Indicator */}
            {kycLimits && (
              <View className="bg-white dark:bg-slate-900/90 rounded-2xl px-4 py-3 mb-4 border border-slate-200 dark:border-slate-800 flex-row justify-between items-center shadow-sm dark:shadow-none">
                <View className="flex-row items-center flex-1 mr-2">
                  <Ionicons name="speedometer-outline" size={16} color="#6366F1" style={{ marginRight: 8 }} />
                  <Text className="text-slate-500 dark:text-slate-400 text-xs">
                    Daily Quota: <Text className="text-slate-900 dark:text-slate-100 font-bold">{kycLimits.formattedRemainingDaily || 'Available'}</Text>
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

            <TransferForm
              onReview={() => setIsReviewVisible(true)}
              onSelectBeneficiaryPress={() => setIsRecipientPickerVisible(true)}
            />
          </View>
        )}

        {/* Tab 2: Transfer History */}
        {activeTab === 'history' && (
          <View className="flex-1">
            <FlatList
              data={allTransfers}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const itemCurrency = item.currency || item.sourceCurrency;
                const formattedAmt = formatMinorUnits(item.amountCents, itemCurrency);
                const formattedFee = formatMinorUnits(item.feeCents, itemCurrency);

                return (
                  <View className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 mb-3 shadow-sm dark:shadow-none">
                    <View className="flex-row items-center justify-between mb-1">
                      <View className="flex-row items-center flex-1 mr-2">
                        <View className="w-9 h-9 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/20 items-center justify-center mr-3">
                          <Ionicons name="arrow-up" size={18} color="#6366F1" />
                        </View>
                        <View className="flex-1">
                          <Text className="text-slate-900 dark:text-white text-base font-extrabold tracking-tight" numberOfLines={1}>
                            {item.beneficiaryName}
                          </Text>
                          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium" numberOfLines={1}>
                            {item.reference ? item.reference : 'Money Transfer'}
                          </Text>
                        </View>
                      </View>
                      <View className="items-end">
                        <Text className="text-slate-900 dark:text-white text-base font-black">
                          -{formattedAmt}
                        </Text>
                        <Text className="text-slate-400 text-[10px] font-medium">Fee: {formattedFee}</Text>
                      </View>
                    </View>

                    <View className="flex-row justify-between items-center pt-2.5 mt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <Text className="text-slate-400 text-[11px] font-medium">
                        {new Date(item.createdAt || item.created_at || '').toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </Text>
                      <View className="bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                        <Text className="text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold uppercase tracking-wider">
                          {item.status}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              }}
              refreshControl={
                <RefreshControl
                  refreshing={isHistoryRefetching}
                  onRefresh={() => { refetchHistory(); }}
                  tintColor="#6366F1"
                  colors={['#6366F1']}
                />
              }
              onEndReached={() => {
                if (hasNextPage && !isFetchingNextPage) {
                  fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.5}
              ListFooterComponent={
                isFetchingNextPage ? (
                  <View className="py-4 items-center">
                    <ActivityIndicator size="small" color="#6366F1" />
                  </View>
                ) : undefined
              }
              ListEmptyComponent={
                !isHistoryLoading ? (
                  <View className="items-center justify-center py-16">
                    <View className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-slate-900 items-center justify-center mb-3">
                      <Ionicons name="receipt-outline" size={28} color="#94A3B8" />
                    </View>
                    <Text className="text-slate-900 dark:text-white text-base font-bold mb-1">
                      No Transfers Yet
                    </Text>
                    <Text className="text-slate-400 text-xs text-center font-medium max-w-xs">
                      Executed transfers and settlements will be listed here chronologically.
                    </Text>
                  </View>
                ) : undefined
              }
              showsVerticalScrollIndicator={false}
              contentContainerClassName="pb-6"
            />
          </View>
        )}

        {/* Recipient Picker Modal */}
        <Modal
          visible={isRecipientPickerVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setIsRecipientPickerVisible(false)}
        >
          <View className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4">
            <View className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-[32px] sm:rounded-3xl p-6 max-h-[80%] shadow-2xl">
              <View className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-5 sm:hidden" />

              <View className="flex-row justify-between items-center mb-4">
                <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight">
                  Select Recipient
                </Text>
                <TouchableOpacity
                  onPress={() => setIsRecipientPickerVisible(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center active:opacity-60"
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <FlatList
                data={beneficiaries}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <BeneficiaryCard
                    beneficiary={item}
                    isSelected={item.id === selectedBeneficiaryId}
                    onPress={(b) => {
                      setSelectedBeneficiary(b.id, b.currency);
                      setIsRecipientPickerVisible(false);
                    }}
                  />
                )}
                ListEmptyComponent={
                  <View className="py-10 items-center">
                    <Text className="text-slate-400 text-xs font-medium text-center">
                      No saved beneficiaries. Please add one first from the Beneficiaries tab.
                    </Text>
                  </View>
                }
              />
            </View>
          </View>
        </Modal>

        {/* Review Confirmation Sheet */}
        <TransferReviewSheet
          visible={isReviewVisible}
          beneficiary={selectedBeneficiary}
          amountCents={amountCents}
          currency={currency}
          reference={reference}
          onConfirm={handleOpenPin}
          onCancel={() => setIsReviewVisible(false)}
        />

        {/* Transient 4-Digit Security PIN Modal */}
        <Modal
          visible={isPinModalVisible}
          animationType="slide"
          transparent
          onRequestClose={() => {
            if (!executeMutation.isPending) setIsPinModalVisible(false);
          }}
        >
          <View className="flex-1 bg-black/85 justify-center items-center p-5">
            <View className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl">
              {executeMutation.isPending ? (
                <View className="items-center py-10">
                  <ActivityIndicator size="large" color="#6366F1" className="mb-4" />
                  <Text className="text-slate-900 dark:text-white text-lg font-black mb-1">
                    Executing Transfer...
                  </Text>
                  <Text className="text-slate-500 dark:text-slate-400 text-xs text-center font-medium">
                    Securing atomic double-entry ledger settlement and idempotency lock.
                  </Text>
                </View>
              ) : (
                <PinPad
                  title="Authorize Transfer"
                  subtitle={`Enter your 4-digit PIN to transfer ${formatMinorUnits(amountCents, currency)}`}
                  onComplete={handlePinComplete}
                  onCancel={() => setIsPinModalVisible(false)}
                  error={pinError}
                />
              )}
            </View>
          </View>
        </Modal>

        {/* Transfer Success Receipt Modal */}
        <TransferReceiptModal
          visible={!!completedTransfer}
          transfer={completedTransfer}
          onDone={handleDoneReceipt}
        />
      </View>
    </SafeAreaView>
  );
}
