import React from 'react';
import { View, Text, Modal, ScrollView } from 'react-native';
import { Button } from '../common/Button';
import { TransferDto } from '../../types/transfer.types';
import { formatMinorUnits } from '../../utils/money';

interface TransferReceiptModalProps {
  visible: boolean;
  transfer: TransferDto | null;
  onDone: () => void;
}

export const TransferReceiptModal: React.FC<TransferReceiptModalProps> = ({
  visible,
  transfer,
  onDone
}) => {
  if (!transfer) return null;

  const currency = transfer.currency || transfer.sourceCurrency;
  const formattedAmount = formatMinorUnits(transfer.amountCents, currency);
  const formattedFee = formatMinorUnits(transfer.feeCents, currency);

  const amountBig = BigInt(transfer.amountCents || '0');
  const feeBig = BigInt(transfer.feeCents || '0');
  const totalDebited = formatMinorUnits(amountBig + feeBig, currency);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onDone}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.8)', justifyContent: 'center', padding: 20 }}>
        <View
          style={{
            backgroundColor: '#0F172A',
            borderRadius: 24,
            padding: 24,
            borderWidth: 1,
            borderColor: '#10B98140'
          }}
        >
          {/* Success Check Icon */}
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: '#10B98120',
              alignItems: 'center',
              justifyContent: 'center',
              alignSelf: 'center',
              marginBottom: 16
            }}
          >
            <Text style={{ color: '#10B981', fontSize: 32, fontWeight: 'bold' }}>✓</Text>
          </View>

          <Text
            style={{
              color: '#FFFFFF',
              fontSize: 22,
              fontWeight: '800',
              textAlign: 'center',
              marginBottom: 4
            }}
          >
            Transfer Completed!
          </Text>

          <Text
            style={{
              color: '#94A3B8',
              fontSize: 14,
              textAlign: 'center',
              marginBottom: 20
            }}
          >
            Your transfer was executed and settled authoritatively.
          </Text>

          {/* Transaction Metadata Details */}
          <ScrollView style={{ maxHeight: 300, marginBottom: 20 }} showsVerticalScrollIndicator={false}>
            <View
              style={{
                backgroundColor: '#1E293B',
                borderRadius: 14,
                padding: 16,
                borderWidth: 1,
                borderColor: '#334155'
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ color: '#94A3B8', fontSize: 13 }}>Recipient</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>
                  {transfer.beneficiaryName}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ color: '#94A3B8', fontSize: 13 }}>Amount Sent</Text>
                <Text style={{ color: '#10B981', fontSize: 15, fontWeight: '700' }}>
                  {formattedAmount}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ color: '#94A3B8', fontSize: 13 }}>Platform Fee</Text>
                <Text style={{ color: '#CBD5E1', fontSize: 13 }}>{formattedFee}</Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ color: '#94A3B8', fontSize: 13 }}>Total Debited</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                  {totalDebited}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ color: '#94A3B8', fontSize: 13 }}>Status</Text>
                <View
                  style={{
                    backgroundColor: '#10B98120',
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 6
                  }}
                >
                  <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '700' }}>
                    {transfer.status}
                  </Text>
                </View>
              </View>

              {transfer.reference ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 13 }}>Reference</Text>
                  <Text style={{ color: '#CBD5E1', fontSize: 13 }}>{transfer.reference}</Text>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={{ color: '#94A3B8', fontSize: 13 }}>Transaction ID</Text>
                <Text
                  style={{ color: '#64748B', fontSize: 11, fontFamily: 'monospace', maxWidth: 160 }}
                  numberOfLines={1}
                >
                  {transfer.id}
                </Text>
              </View>
            </View>
          </ScrollView>

          <Button title="Done" onPress={onDone} style={{ width: '100%' }} />
        </View>
      </View>
    </Modal>
  );
};
