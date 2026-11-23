import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  SafeAreaView
} from 'react-native';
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
    <SafeAreaView style={{ flex: 1, backgroundColor: '#0B0F19' }}>
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16 }}>
        {/* Title & Add Button Bar */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16
          }}
        >
          <View>
            <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '800' }}>
              Beneficiaries
            </Text>
            <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>
              Manage saved bank & peer transfer recipients
            </Text>
          </View>
          <Button
            title="+ Add"
            onPress={() => setIsAddModalVisible(true)}
            style={{ paddingHorizontal: 16 }}
          />
        </View>

        {/* Search Input */}
        <View
          style={{
            backgroundColor: '#1E293B',
            borderRadius: 12,
            borderWidth: 1,
            borderColor: '#334155',
            paddingHorizontal: 14,
            paddingVertical: 10,
            marginBottom: 16
          }}
        >
          <TextInput
            placeholder="Search by name, account, or currency..."
            placeholderTextColor="#64748B"
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={{ color: '#FFFFFF', fontSize: 14 }}
            autoCapitalize="none"
          />
        </View>

        {/* Error Banner */}
        {error && (
          <View
            style={{
              backgroundColor: '#EF444420',
              borderWidth: 1,
              borderColor: '#EF4444',
              borderRadius: 10,
              padding: 12,
              marginBottom: 16
            }}
          >
            <Text style={{ color: '#FCA5A5', fontSize: 13 }}>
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
              tintColor="#3B82F6"
            />
          }
          ListEmptyComponent={
            !isLoading ? (
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 48 }}>
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    backgroundColor: '#1E293B',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 16
                  }}
                >
                  <Text style={{ fontSize: 28 }}>👥</Text>
                </View>
                <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginBottom: 6 }}>
                  {searchQuery ? 'No Recipients Found' : 'No Beneficiaries Yet'}
                </Text>
                <Text
                  style={{
                    color: '#94A3B8',
                    fontSize: 14,
                    textAlign: 'center',
                    marginBottom: 20,
                    maxWidth: 280
                  }}
                >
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
          contentContainerStyle={{ paddingBottom: 24 }}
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
