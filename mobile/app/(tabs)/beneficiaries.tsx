import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  RefreshControl,
  TouchableOpacity
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useBeneficiariesQuery } from '../../src/hooks/use-beneficiaries';
import { BeneficiaryCard } from '../../src/components/beneficiary/BeneficiaryCard';
import { AddBeneficiaryModal } from '../../src/components/beneficiary/AddBeneficiaryModal';
import { BeneficiaryDetailSheet } from '../../src/components/beneficiary/BeneficiaryDetailSheet';
import { BeneficiaryDto } from '../../src/types/beneficiary.types';
import { Button } from '../../src/components/common/Button';

export default function BeneficiariesScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'BANK' | 'INTERNAL'>('ALL');
  const [isAddModalVisible, setIsAddModalVisible] = useState(false);
  const [selectedBeneficiary, setSelectedBeneficiary] = useState<BeneficiaryDto | null>(null);

  const { data: beneficiaries = [], isLoading, isRefetching, refetch, error } =
    useBeneficiariesQuery();

  const filteredBeneficiaries = useMemo(() => {
    let list = beneficiaries;
    if (filterType !== 'ALL') {
      list = list.filter((b) => b.type === filterType);
    }
    const q = searchQuery.toLowerCase().trim();
    if (!q) return list;
    return list.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.accountIdentifier.toLowerCase().includes(q) ||
        b.currency.toLowerCase().includes(q) ||
        (b.bankName && b.bankName.toLowerCase().includes(q))
    );
  }, [beneficiaries, searchQuery, filterType]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      <View className="flex-1 px-4 sm:px-6 md:px-8 pt-3 max-w-4xl mx-auto w-full">
        {/* Title & Add Button Bar */}
        <View className="flex-row justify-between items-center mb-5 px-1">
          <View>
            <Text className="text-slate-900 dark:text-white text-2xl font-black tracking-tight">
              Beneficiaries
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium">
              Manage saved bank & peer transfer recipients
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Add new beneficiary"
            onPress={() => setIsAddModalVisible(true)}
            className="flex-row items-center bg-indigo-600 active:bg-indigo-700 py-2.5 px-4 rounded-xl shadow-md shadow-indigo-600/30"
          >
            <Ionicons name="add" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text className="text-white text-xs font-bold">Add</Text>
          </TouchableOpacity>
        </View>

        {/* Search Input Bar */}
        <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2 mb-3 flex-row items-center shadow-sm dark:shadow-none">
          <Ionicons name="search" size={18} color="#94A3B8" style={{ marginRight: 10 }} />
          <TextInput
            placeholder="Search by name, account, or currency..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            className="flex-1 text-slate-900 dark:text-white text-sm font-medium py-1.5"
            autoCapitalize="none"
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} className="p-1">
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Type Filter Pills */}
        <View className="flex-row gap-2 mb-4 px-0.5">
          {[
            { id: 'ALL', label: 'All Recipients' },
            { id: 'BANK', label: 'Bank Accounts' },
            { id: 'INTERNAL', label: 'FinFlow Peers' }
          ].map((tab) => {
            const isSelected = filterType === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setFilterType(tab.id as any)}
                className={`py-1.5 px-3.5 rounded-full border transition-all ${
                  isSelected
                    ? 'bg-indigo-600 border-indigo-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 active:bg-slate-100'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    isSelected ? 'text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Error Banner */}
        {error && (
          <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4 flex-row items-center">
            <Ionicons name="alert-circle" size={16} color="#F43F5E" style={{ marginRight: 8 }} />
            <Text className="text-rose-600 dark:text-rose-400 text-xs font-bold flex-1">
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
                <View className="w-16 h-16 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 items-center justify-center mb-4 shadow-sm">
                  <Ionicons name="people-outline" size={28} color="#94A3B8" />
                </View>
                <Text className="text-slate-900 dark:text-white text-lg font-black mb-1">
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
