import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  RefreshControl
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBeneficiariesQuery } from '../../src/hooks/use-beneficiaries';
import { BeneficiaryCard } from '../../src/components/beneficiary/BeneficiaryCard';
import { AddBeneficiaryModal } from '../../src/components/beneficiary/AddBeneficiaryModal';
import { BeneficiaryDetailSheet } from '../../src/components/beneficiary/BeneficiaryDetailSheet';
import { BeneficiaryDto } from '../../src/types/beneficiary.types';
import { Button } from '../../src/components/common/Button';

export default function BeneficiariesScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalVisible, setIsAddModalVisible] = useState(false);
  const [selectedBeneficiary, setSelectedBeneficiary] = useState<BeneficiaryDto | null>(null);

  const { data: beneficiaries = [], isLoading, isRefetching, refetch, error } =
    useBeneficiariesQuery();

  const filteredBeneficiaries = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return beneficiaries;
    return beneficiaries.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.accountIdentifier.toLowerCase().includes(q) ||
        b.currency.toLowerCase().includes(q) ||
        (b.bankName && b.bankName.toLowerCase().includes(q))
    );
  }, [beneficiaries, searchQuery]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      <View className="flex-1 px-5 pt-4 max-w-4xl mx-auto w-full">
        {/* Title & Add Button Bar */}
        <View className="flex-row justify-between items-center mb-5">
          <View>
            <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight">
              Beneficiaries
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-1">
              Manage saved bank & peer transfer recipients
            </Text>
          </View>
          <Button
            title="+ Add"
            onPress={() => setIsAddModalVisible(true)}
            className="px-5 min-h-[42px] py-2"
          />
        </View>

        {/* Search Input */}
        <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 mb-4 flex-row items-center shadow-sm dark:shadow-none">
          <TextInput
            placeholder="Search by name, account, or currency..."
            placeholderTextColor="#64748B"
            value={searchQuery}
            onChangeText={setSearchQuery}
            className="flex-1 text-slate-900 dark:text-white text-sm font-medium"
            autoCapitalize="none"
          />
        </View>

        {/* Error Banner */}
        {error && (
          <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4">
            <Text className="text-rose-500 dark:text-rose-400 text-xs font-semibold">
              {error.message || 'Failed to load recipients'}
            </Text>
          </View>
        )}

        {/* List / Empty State */}
        <FlatList
          data={filteredBeneficiaries}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <BeneficiaryCard
              beneficiary={item}
              onPress={(b) => setSelectedBeneficiary(b)}
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => { refetch(); }}
              tintColor="#6366F1"
              colors={['#6366F1']}
            />
          }
          ListEmptyComponent={
            !isLoading ? (
              <View className="items-center justify-center py-16">
                <View className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 items-center justify-center mb-4">
                  <Text className="text-2xl">👥</Text>
                </View>
                <Text className="text-slate-900 dark:text-white text-lg font-bold mb-1.5">
                  {searchQuery ? 'No Recipients Found' : 'No Beneficiaries Yet'}
                </Text>
                <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mb-6 max-w-xs font-medium">
                  {searchQuery
                    ? `No recipients matching "${searchQuery}".`
                    : 'Add trusted bank accounts and FinFlow peers for instant money transfers.'}
                </Text>
                {!searchQuery && (
                  <Button
                    title="Add Your First Recipient"
                    onPress={() => setIsAddModalVisible(true)}
                  />
                )}
              </View>
            ) : undefined
          }
          contentContainerClassName="pb-6"
          showsVerticalScrollIndicator={false}
        />

        {/* Modals */}
        <AddBeneficiaryModal
          visible={isAddModalVisible}
          onClose={() => setIsAddModalVisible(false)}
        />

        <BeneficiaryDetailSheet
          beneficiary={selectedBeneficiary}
          visible={!!selectedBeneficiary}
          onClose={() => setSelectedBeneficiary(null)}
        />
      </View>
    </SafeAreaView>
  );
}
