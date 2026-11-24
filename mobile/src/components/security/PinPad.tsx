import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

interface PinPadProps {
  onComplete: (pin: string) => void;
  onCancel?: () => void;
  title?: string;
  subtitle?: string;
  error?: string;
  isConfirmMode?: boolean;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

export const PinPad: React.FC<PinPadProps> = ({
  onComplete,
  onCancel,
  title = 'Enter Security PIN',
  subtitle = 'Authorize financial transaction',
  error,
  isConfirmMode = false
}) => {
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [internalError, setInternalError] = useState<string | null>(null);

  const displayError = error || internalError;

  const handleDigit = (digit: string) => {
    if (digit === '⌫') {
      setPin((prev) => prev.slice(0, -1));
      setInternalError(null);
      return;
    }

    if (pin.length >= 4) return;

    const nextPin = pin + digit;
    setPin(nextPin);
    setInternalError(null);

    if (nextPin.length === 4) {
      if (isConfirmMode && !confirmStep) {
        setFirstPin(nextPin);
        setPin('');
        setConfirmStep(true);
      } else if (isConfirmMode && confirmStep) {
        if (nextPin === firstPin) {
          onComplete(nextPin);
        } else {
          setInternalError('PINs do not match. Please re-enter.');
          setPin('');
          setConfirmStep(false);
          setFirstPin('');
        }
      } else {
        onComplete(nextPin);
      }
    }
  };

  return (
    <View className="items-center w-full max-w-xs mx-auto">
      <Text className="text-white text-xl font-bold tracking-tight mb-1 text-center">
        {confirmStep ? 'Confirm Security PIN' : title}
      </Text>
      <Text className="text-slate-400 text-xs mb-6 text-center font-medium">
        {confirmStep ? 'Re-enter your 4-digit PIN to confirm' : subtitle}
      </Text>

      {/* PIN Dots */}
      <View className="flex-row gap-4 mb-6">
        {[0, 1, 2, 3].map((index) => {
          const isFilled = pin.length > index;
          return (
            <View
              key={index}
              className={`w-4 h-4 rounded-full transition-all ${
                displayError
                  ? 'bg-rose-500'
                  : isFilled
                  ? 'bg-indigo-500 shadow-md shadow-indigo-500/40'
                  : 'bg-slate-800 border border-slate-700'
              }`}
            />
          );
        })}
      </View>

      {/* Error Message */}
      {displayError ? (
        <Text
          accessibilityLiveRegion="assertive"
          className="text-rose-400 text-xs font-semibold mb-4 text-center"
        >
          {displayError}
        </Text>
      ) : null}

      {/* Numeric Keypad */}
      <View className="flex-row flex-wrap w-64 justify-between gap-y-3">
        {DIGITS.map((digit, index) => {
          if (digit === '') {
            return <View key={index} className="w-18 h-18" />;
          }

          const isBackspace = digit === '⌫';

          return (
            <TouchableOpacity
              key={index}
              accessibilityRole="button"
              accessibilityLabel={isBackspace ? 'Backspace' : `Digit ${digit}`}
              onPress={() => handleDigit(digit)}
              className={`w-18 h-18 rounded-2xl items-center justify-center active:scale-95 transition-all ${
                isBackspace
                  ? 'bg-slate-900/60 border border-slate-800'
                  : 'bg-slate-900 border border-slate-800/80 active:bg-indigo-600/20'
              }`}
            >
              <Text
                className={`font-black ${
                  isBackspace
                    ? 'text-slate-400 text-lg'
                    : 'text-white text-2xl'
                }`}
              >
                {digit}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Cancel Action */}
      {onCancel && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Cancel PIN entry"
          onPress={onCancel}
          className="mt-6 py-2 px-4 active:opacity-75"
        >
          <Text className="text-slate-400 text-xs font-bold uppercase tracking-wider">
            Cancel
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};
