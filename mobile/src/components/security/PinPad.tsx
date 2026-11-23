import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

interface PinPadProps {
  title?: string;
  subtitle?: string;
  isConfirmMode?: boolean;
  onComplete: (pin: string) => void;
  onCancel?: () => void;
  error?: string;
}

/**
 * High-Security 4-Digit PIN Pad
 * Invariants:
 * 1. PIN digits exist strictly in transient React component state.
 * 2. Never persisted to SecureStore, AsyncStorage, Zustand, or logs.
 * 3. Delivers clean 4-digit PIN string to onComplete callback.
 */
export const PinPad: React.FC<PinPadProps> = ({
  title = 'Enter Security PIN',
  subtitle = 'Enter your 4-digit security PIN',
  isConfirmMode = false,
  onComplete,
  onCancel,
  error: externalError
}) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [step, setStep] = useState<'create' | 'confirm'>(isConfirmMode ? 'create' : 'confirm');
  const [localError, setLocalError] = useState<string | null>(null);

  const activePin = step === 'create' ? pin : confirmPin;

  const handleDigitPress = (digit: string) => {
    setLocalError(null);
    if (activePin.length >= 4) return;

    const newPin = activePin + digit;

    if (step === 'create') {
      setPin(newPin);
      if (newPin.length === 4) {
        if (isConfirmMode) {
          setTimeout(() => {
            setStep('confirm');
          }, 150);
        } else {
          onComplete(newPin);
        }
      }
    } else {
      setConfirmPin(newPin);
      if (newPin.length === 4) {
        if (isConfirmMode && newPin !== pin) {
          setLocalError('PIN codes do not match. Please try again.');
          setTimeout(() => {
            setPin('');
            setConfirmPin('');
            setStep('create');
          }, 800);
        } else {
          onComplete(isConfirmMode ? pin : newPin);
        }
      }
    }
  };

  const handleBackspace = () => {
    setLocalError(null);
    if (step === 'create') {
      setPin((prev) => prev.slice(0, -1));
    } else {
      setConfirmPin((prev) => prev.slice(0, -1));
    }
  };

  const currentDisplayError = localError || externalError;

  return (
    <View style={{ alignItems: 'center', width: '100%', paddingVertical: 16 }}>
      <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginBottom: 6 }}>
        {step === 'confirm' && isConfirmMode ? 'Confirm Security PIN' : title}
      </Text>

      <Text style={{ color: '#94A3B8', fontSize: 14, marginBottom: 24, textAlign: 'center' }}>
        {step === 'confirm' && isConfirmMode ? 'Re-enter your 4-digit PIN to confirm' : subtitle}
      </Text>

      {/* 4 PIN Dots */}
      <View style={{ flexDirection: 'row', gap: 16, marginBottom: 24 }}>
        {[0, 1, 2, 3].map((index) => {
          const isFilled = activePin.length > index;
          return (
            <View
              key={index}
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: isFilled ? '#3B82F6' : '#334155',
                borderWidth: 1,
                borderColor: isFilled ? '#60A5FA' : '#475569'
              }}
            />
          );
        })}
      </View>

      {/* Error Message */}
      {currentDisplayError ? (
        <Text style={{ color: '#EF4444', fontSize: 13, marginBottom: 16, textAlign: 'center' }}>
          {currentDisplayError}
        </Text>
      ) : (
        <View style={{ height: 32 }} />
      )}

      {/* Numeric Keypad (1-9, Back, 0) */}
      <View style={{ width: '80%', maxWidth: 280, gap: 12 }}>
        {[
          ['1', '2', '3'],
          ['4', '5', '6'],
          ['7', '8', '9'],
          ['CANCEL', '0', 'DEL']
        ].map((row, rowIndex) => (
          <View key={rowIndex} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {row.map((item) => {
              if (item === 'CANCEL') {
                return (
                  <TouchableOpacity
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel PIN entry"
                    onPress={onCancel}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 32,
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {onCancel ? (
                      <Text style={{ color: '#64748B', fontSize: 13, fontWeight: '500' }}>Cancel</Text>
                    ) : null}
                  </TouchableOpacity>
                );
              }

              if (item === 'DEL') {
                return (
                  <TouchableOpacity
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel="Delete last digit"
                    onPress={handleBackspace}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 32,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#1E293B'
                    }}
                  >
                    <Text style={{ color: '#94A3B8', fontSize: 15, fontWeight: '600' }}>⌫</Text>
                  </TouchableOpacity>
                );
              }

              return (
                <TouchableOpacity
                  key={item}
                  accessibilityRole="button"
                  accessibilityLabel={`Key ${item}`}
                  onPress={() => handleDigitPress(item)}
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#1E293B'
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '600' }}>{item}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
};
