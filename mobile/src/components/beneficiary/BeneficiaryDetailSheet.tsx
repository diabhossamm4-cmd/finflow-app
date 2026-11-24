import React, { useState } from 'react';
import { View, Text, Modal, TouchableOpacity, Alert, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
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
        <View className="w-full sm:max-w-md bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl p-6 max-h-[85%] shadow-2xl">
          {/* Header */}
          <View className="flex-row justify-between items-center mb-4">
            <Text className="text-white text-xl font-bold tracking-tight">
              {isEditing ? 'Edit Beneficiary' : 'Recipient Details'}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              className="w-8 h-8 rounded-full bg-slate-800 items-center justify-center active:bg-slate-700"
            >
              <Text className="text-slate-400 text-sm font-bold">✕</Text>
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
                  <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-4">
                    <Text className="text-rose-400 text-xs font-semibold">{errorMsg}</Text>
                  </View>
                )}

                <View className="gap-2.5 mt-3 mb-6">
                  <Button
                    title="Save Changes"
                    onPress={handleUpdate}
                    isLoading={updateMutation.isPending}
                    className="w-full"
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
                <View className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 mb-5">
                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-400 text-xs font-medium">Recipient Name</Text>
                    <Text className="text-white text-sm font-bold">
                      {beneficiary.name}
                    </Text>
                  </View>

                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-400 text-xs font-medium">Type</Text>
                    <Text className={`text-xs font-bold ${isBank ? 'text-indigo-400' : 'text-purple-400'}`}>
                      {isBank ? 'Bank Account' : 'Internal FinFlow Peer'}
                    </Text>
                  </View>

                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-400 text-xs font-medium">Currency</Text>
                    <Text className="text-white text-xs font-extrabold">
                      {beneficiary.currency}
                    </Text>
                  </View>

                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-slate-400 text-xs font-medium">Identifier / IBAN</Text>
                    <Text className="text-slate-300 text-xs font-mono">
                      {beneficiary.accountIdentifier}
                    </Text>
                  </View>

                  {isBank && (
                    <View className="flex-row justify-between mb-2.5">
                      <Text className="text-slate-400 text-xs font-medium">Bank Name</Text>
                      <Text className="text-slate-300 text-xs">
                        {beneficiary.bankName || 'Bank'}
                      </Text>
                    </View>
                  )}

                  {beneficiary.country ? (
                    <View className="flex-row justify-between">
                      <Text className="text-slate-400 text-xs font-medium">Country</Text>
                      <Text className="text-slate-300 text-xs">{beneficiary.country}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Actions */}
                <View className="gap-2.5 mb-6">
                  <Button
                    title={`Send Money (${beneficiary.currency})`}
                    onPress={handleSendMoney}
                    className="w-full bg-emerald-600 active:bg-emerald-700"
                  />
                  <Button
                    title="Edit Details"
                    variant="outline"
                    onPress={startEditing}
                    className="w-full"
                  />
                  <Button
                    title="Deactivate Beneficiary"
                    variant="secondary"
                    onPress={handleDelete}
                    isLoading={deleteMutation.isPending}
                    className="w-full border-rose-500/30"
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
