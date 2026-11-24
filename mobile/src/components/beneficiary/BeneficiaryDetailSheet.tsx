import React, { useState } from 'react';
import { View, Text, Modal, TouchableOpacity, Alert, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BeneficiaryDto } from '../../types/beneficiary.types';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { useTransferStore } from '../../stores/transfer-store';
import {
  useUpdateBeneficiaryMutation,
  useDeleteBeneficiaryMutation
} from '../../hooks/use-beneficiaries';

interface BeneficiaryDetailSheetProps {
  beneficiary: BeneficiaryDto | null;
  visible: boolean;
  onClose: () => void;
}

export const BeneficiaryDetailSheet: React.FC<BeneficiaryDetailSheetProps> = ({
  beneficiary,
  visible,
  onClose
}) => {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBankName, setEditBankName] = useState('');
  const [editCountry, setEditCountry] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const updateMutation = useUpdateBeneficiaryMutation();
  const deleteMutation = useDeleteBeneficiaryMutation();

  if (!beneficiary) return null;

  const isBank = beneficiary.type === 'BANK';

  const startEditing = () => {
    setEditName(beneficiary.name);
    setEditBankName(beneficiary.bankName || '');
    setEditCountry(beneficiary.country || '');
    setErrorMsg(null);
    setIsEditing(true);
  };

  const handleUpdate = async () => {
    setErrorMsg(null);
    const cleanName = editName.trim();
    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      setErrorMsg('Name must be between 2 and 100 characters');
      return;
    }

    try {
      await updateMutation.mutateAsync({
        id: beneficiary.id,
        dto: {
          name: cleanName,
          ...(isBank ? { bankName: editBankName.trim() || null } : {}),
          country: editCountry.trim().toUpperCase() || undefined
        }
      });
      setIsEditing(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update beneficiary');
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Deactivate Beneficiary',
      `Are you sure you want to remove ${beneficiary.name}? This will deactivate future transfers to this recipient.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteMutation.mutateAsync(beneficiary.id);
              onClose();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to deactivate beneficiary');
            }
          }
        }
      ]
    );
  };

  const handleSendMoney = () => {
    useTransferStore.getState().setSelectedBeneficiary(beneficiary.id, beneficiary.currency);
    onClose();
    router.push('/(tabs)/transfer');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/75 justify-end sm:justify-center sm:items-center sm:p-4">
        <View className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-[32px] sm:rounded-3xl p-6 max-h-[85%] shadow-2xl">
          {/* Sheet Handle */}
          <View className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-5 sm:hidden" />

          {/* Header */}
          <View className="flex-row justify-between items-center mb-5">
            <View>
              <Text className="text-slate-900 dark:text-white text-xl font-black tracking-tight">
                {isEditing ? 'Edit Recipient' : 'Recipient Details'}
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">
                {isBank ? 'Bank Account Details' : 'FinFlow Peer Profile'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center active:opacity-60"
            >
              <Ionicons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {isEditing ? (
              <View>
                <Input
                  label="Recipient Full Name"
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Recipient Name"
                />
                {isBank && (
                  <Input
                    label="Bank Name"
                    value={editBankName}
                    onChangeText={setEditBankName}
                    placeholder="Bank Name"
                  />
                )}
                {isBank && (
                  <Input
                    label="Country Code (ISO)"
                    value={editCountry}
                    onChangeText={setEditCountry}
                    placeholder="e.g. USA"
                    maxLength={3}
                    autoCapitalize="characters"
                  />
                )}

                {errorMsg && (
                  <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4 flex-row items-center">
                    <Ionicons name="alert-circle" size={16} color="#F43F5E" style={{ marginRight: 8 }} />
                    <Text className="text-rose-600 dark:text-rose-400 text-xs font-bold flex-1">{errorMsg}</Text>
                  </View>
                )}

                <View className="gap-2.5 mt-3 mb-6">
                  <Button
                    title="Save Changes"
                    onPress={handleUpdate}
                    isLoading={updateMutation.isPending}
                    className="w-full shadow-md shadow-indigo-600/30"
                  />
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setIsEditing(false)}
                    className="w-full"
                  />
                </View>
              </View>
            ) : (
              <View>
                {/* Overview Card */}
                <View className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4.5 mb-5">
                  <View className="flex-row justify-between mb-3">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Legal Name</Text>
                    <Text className="text-slate-900 dark:text-white text-sm font-extrabold">
                      {beneficiary.name}
                    </Text>
                  </View>

                  <View className="flex-row justify-between mb-3">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Type</Text>
                    <View className="flex-row items-center">
                      <View className={`w-1.5 h-1.5 rounded-full mr-1.5 ${isBank ? 'bg-indigo-500' : 'bg-emerald-500'}`} />
                      <Text className={`text-xs font-bold ${isBank ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {isBank ? 'Bank Account' : 'Internal Peer'}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row justify-between mb-3">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Currency</Text>
                    <Text className="text-slate-900 dark:text-white text-xs font-extrabold">
                      {beneficiary.currency}
                    </Text>
                  </View>

                  <View className="flex-row justify-between mb-3">
                    <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Identifier / IBAN</Text>
                    <Text className="text-slate-800 dark:text-slate-200 text-xs font-mono font-medium">
                      {beneficiary.accountIdentifier}
                    </Text>
                  </View>

                  {isBank && (
                    <View className="flex-row justify-between mb-3">
                      <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Bank Name</Text>
                      <Text className="text-slate-800 dark:text-slate-200 text-xs font-semibold">
                        {beneficiary.bankName || 'Bank'}
                      </Text>
                    </View>
                  )}

                  {beneficiary.country ? (
                    <View className="flex-row justify-between">
                      <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium">Country</Text>
                      <Text className="text-slate-800 dark:text-slate-200 text-xs font-semibold">{beneficiary.country}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Actions */}
                <View className="gap-2.5 mb-6">
                  <Button
                    title={`Send Money (${beneficiary.currency})`}
                    onPress={handleSendMoney}
                    className="w-full bg-emerald-600 active:bg-emerald-700 shadow-md shadow-emerald-600/30"
                  />
                  <Button
                    title="Edit Details"
                    variant="outline"
                    onPress={startEditing}
                    className="w-full"
                  />
                  <Button
                    title="Deactivate Beneficiary"
                    variant="danger"
                    onPress={handleDelete}
                    isLoading={deleteMutation.isPending}
                    className="w-full"
                  />
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
