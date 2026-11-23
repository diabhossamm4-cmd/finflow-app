import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  SafeAreaView,
  Modal,
  ActivityIndicator
} from 'react-native';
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
import { Button } from '../../src/components/common/Button';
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
    idempotencyKey,
    setSelectedBeneficiary,
    acquireIdempotencyKey,
    resetTransfer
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

  // Flattened transfer pages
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

    // Acquire or reuse active idempotency key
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

      // Terminal Success: close PIN pad, show authoritative receipt, reset wizard
      setIsPinModalVisible(false);
      setCompletedTransfer(response.transfer);
      resetTransfer();
    } catch (err: any) {
      const appErr = err as AppError;
      setApiError(appErr);

      if (appErr.statusCode === 401 && String(appErr.message).includes('PIN')) {
        // Incorrect PIN: keep modal open and display error on PinPad
        setPinError('Incorrect 4-digit PIN. Please re-enter.');
      } else {
        // Other errors (KYC, Insufficient Funds, Network): close PIN modal and show error banner
        setIsPinModalVisible(false);
      }
    }
  };

  const handleDoneReceipt = () => {
    setCompletedTransfer(null);
    setActiveTab('history');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#0B0F19' }}>
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16 }}>
        {/* Top Segmented Tab Control */}
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: '#1E293B',
            borderRadius: 12,
            padding: 4,
            marginBottom: 20
          }}
        >
          <TouchableOpacity
            onPress={() => setActiveTab('send')}
            style={{
              flex: 1,
              paddingVertical: 10,
              alignItems: 'center',
              borderRadius: 8,
              backgroundColor: activeTab === 'send' ? '#3B82F6' : 'transparent'
            }}
          >
            <Text
              style={{
                color: activeTab === 'send' ? '#FFFFFF' : '#94A3B8',
                fontSize: 14,
                fontWeight: '700'
              }}
            >
              Send Money
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab('history')}
            style={{
              flex: 1,
              paddingVertical: 10,
              alignItems: 'center',
              borderRadius: 8,
              backgroundColor: activeTab === 'history' ? '#3B82F6' : 'transparent'
            }}
          >
            <Text
              style={{
                color: activeTab === 'history' ? '#FFFFFF' : '#94A3B8',
                fontSize: 14,
                fontWeight: '700'
              }}
            >
              Transfer History
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab 1: Send Money Wizard */}
        {activeTab === 'send' && (
          <View style={{ flex: 1 }}>
            {/* KYC Transaction Limit Exceeded Banner */}
            {apiError && (apiError.statusCode === 422 || apiError.code === 'KYC_LIMIT_EXCEEDED') && (
              <View
                style={{
                  backgroundColor: '#EF444420',
                  borderWidth: 1,
                  borderColor: '#EF4444',
                  borderRadius: 14,
                  padding: 16,
                  marginBottom: 16
                }}
              >
                <Text style={{ color: '#EF4444', fontSize: 15, fontWeight: '700', marginBottom: 4 }}>
                  ⚠️ KYC Transaction Limit Exceeded
                </Text>
                <Text style={{ color: '#FCA5A5', fontSize: 13, lineHeight: 18 }}>
                  {apiError.message}
                </Text>
                {apiError.details?.remainingCents !== undefined && (
                  <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginTop: 8 }}>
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
                  style={{
                    backgroundColor: apiError.isNetworkError ? '#F59E0B20' : '#EF444420',
                    borderWidth: 1,
                    borderColor: apiError.isNetworkError ? '#F59E0B' : '#EF4444',
                    borderRadius: 12,
                    padding: 14,
                    marginBottom: 16
                  }}
                >
                  <Text
                    style={{
                      color: apiError.isNetworkError ? '#F59E0B' : '#EF4444',
                      fontSize: 14,
                      fontWeight: '700'
                    }}
                  >
                    {apiError.isNetworkError ? 'Network Connection Lost' : 'Transfer Failed'}
                  </Text>
                  <Text style={{ color: '#E2E8F0', fontSize: 13, marginTop: 4 }}>
                    {apiError.message}
                  </Text>
                  {apiError.isNetworkError && (
                    <Text style={{ color: '#94A3B8', fontSize: 12, marginTop: 6 }}>
                      Idempotency key is preserved. You can safely retry without duplicate deduction.
                    </Text>
                  )}
                </View>
              )}

            {/* Informational KYC Daily Limit Indicator */}
            {kycLimits && (
              <View
                style={{
                  backgroundColor: '#1E293B',
                  borderRadius: 10,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  marginBottom: 16,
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

            <TransferForm
              onReview={() => setIsReviewVisible(true)}
              onSelectBeneficiaryPress={() => setIsRecipientPickerVisible(true)}
            />
          </View>
        )}

        {/* Tab 2: Transfer History (Infinite Scrolling) */}
        {activeTab === 'history' && (
          <View style={{ flex: 1 }}>
            <FlatList
              data={allTransfers}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const itemCurrency = item.currency || item.sourceCurrency;
                const formattedAmt = formatMinorUnits(item.amountCents, itemCurrency);
                const formattedFee = formatMinorUnits(item.feeCents, itemCurrency);

                return (
                  <View
                    style={{
                      backgroundColor: '#1E293B',
                      borderRadius: 14,
                      padding: 16,
                      marginBottom: 12,
                      borderWidth: 1,
                      borderColor: '#334155'
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>
                        {item.beneficiaryName}
                      </Text>
                      <Text style={{ color: '#10B981', fontSize: 16, fontWeight: '800' }}>
                        {formattedAmt}
                      </Text>
                    </View>

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text style={{ color: '#94A3B8', fontSize: 13 }}>
                        {item.reference ? item.reference : 'Money Transfer'}
                      </Text>
                      <Text style={{ color: '#64748B', fontSize: 12 }}>Fee: {formattedFee}</Text>
                    </View>

                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderTopWidth: 1,
                        borderTopColor: '#334155',
                        paddingTop: 8
                      }}
                    >
                      <Text style={{ color: '#64748B', fontSize: 11 }}>
                        {new Date(item.createdAt || item.created_at || '').toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </Text>
                      <View
                        style={{
                          backgroundColor: '#10B98120',
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 6
                        }}
                      >
                        <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '700' }}>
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
                  tintColor="#3B82F6"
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
                  <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color="#3B82F6" />
                  </View>
                ) : undefined
              }
              ListEmptyComponent={
                !isHistoryLoading ? (
                  <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 48 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 16, textAlign: 'center' }}>
                      No transfers found. Completed transfers will appear here.
                    </Text>
                  </View>
                ) : undefined
              }
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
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
          <View style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.7)', justifyContent: 'flex-end' }}>
            <View
              style={{
                backgroundColor: '#0F172A',
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                padding: 24,
                maxHeight: '80%',
                borderWidth: 1,
                borderColor: '#1E293B'
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>
                  Select Recipient
                </Text>
                <TouchableOpacity onPress={() => setIsRecipientPickerVisible(false)}>
                  <Text style={{ color: '#94A3B8', fontSize: 18, fontWeight: '600' }}>✕</Text>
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
                  <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                    <Text style={{ color: '#94A3B8', fontSize: 14 }}>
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
          <View style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.85)', justifyContent: 'center', padding: 20 }}>
            <View
              style={{
                backgroundColor: '#0F172A',
                borderRadius: 24,
                padding: 24,
                borderWidth: 1,
                borderColor: '#1E293B'
              }}
            >
              {executeMutation.isPending ? (
                <View style={{ alignItems: 'center', paddingVertical: 40 }}>
                  <ActivityIndicator size="large" color="#3B82F6" style={{ marginBottom: 16 }} />
                  <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginBottom: 4 }}>
                    Executing Transfer...
                  </Text>
                  <Text style={{ color: '#94A3B8', fontSize: 13, textAlign: 'center' }}>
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
