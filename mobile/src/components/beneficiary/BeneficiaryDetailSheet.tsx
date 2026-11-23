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
      <View style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.7)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: '#0F172A',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 24,
            maxHeight: '85%',
            borderWidth: 1,
            borderColor: '#1E293B'
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 16
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700' }}>
              {isEditing ? 'Edit Beneficiary' : 'Recipient Details'}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={{ color: '#94A3B8', fontSize: 18, fontWeight: '600' }}>✕</Text>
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
                    <Text style={{ color: '#FCA5A5', fontSize: 13 }}>{errorMsg}</Text>
                  </View>
                )}

                <View style={{ gap: 10, marginTop: 12, marginBottom: 24 }}>
                  <Button
                    title="Save Changes"
                    onPress={handleUpdate}
                    isLoading={updateMutation.isPending}
                    style={{ width: '100%' }}
                  />
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setIsEditing(false)}
                    style={{ width: '100%' }}
                  />
                </View>
              </View>
            ) : (
              <View>
                {/* Overview Card */}
                <View
                  style={{
                    backgroundColor: '#1E293B',
                    borderRadius: 14,
                    padding: 18,
                    marginBottom: 20,
                    borderWidth: 1,
                    borderColor: '#334155'
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 13 }}>Recipient Name</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
                      {beneficiary.name}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 13 }}>Type</Text>
                    <Text style={{ color: isBank ? '#60A5FA' : '#A78BFA', fontSize: 14, fontWeight: '600' }}>
                      {isBank ? 'Bank Account' : 'Internal FinFlow Peer'}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 13 }}>Currency</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                      {beneficiary.currency}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 13 }}>Identifier / IBAN</Text>
                    <Text style={{ color: '#CBD5E1', fontSize: 13, fontFamily: 'monospace' }}>
                      {beneficiary.accountIdentifier}
                    </Text>
                  </View>

                  {isBank && (
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                      <Text style={{ color: '#94A3B8', fontSize: 13 }}>Bank Name</Text>
                      <Text style={{ color: '#CBD5E1', fontSize: 13 }}>
                        {beneficiary.bankName || 'Bank'}
                      </Text>
                    </View>
                  )}

                  {beneficiary.country ? (
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: '#94A3B8', fontSize: 13 }}>Country</Text>
                      <Text style={{ color: '#CBD5E1', fontSize: 13 }}>{beneficiary.country}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Actions */}
                <View style={{ gap: 10, marginBottom: 24 }}>
                  <Button
                    title={`Send Money (${beneficiary.currency})`}
                    onPress={handleSendMoney}
                    style={{ width: '100%', backgroundColor: '#10B981' }}
                  />
                  <Button
                    title="Edit Details"
                    variant="outline"
                    onPress={startEditing}
                    style={{ width: '100%' }}
                  />
                  <Button
                    title="Deactivate Beneficiary"
                    variant="secondary"
                    onPress={handleDelete}
                    isLoading={deleteMutation.isPending}
                    style={{ width: '100%', borderColor: '#EF444440' }}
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
