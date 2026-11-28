import React, { useState } from 'react';
import { View, Text, Pressable, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring
} from 'react-native-reanimated';

interface PinPadProps {
  title?: string;
  subtitle?: string;
  onSuccess?: (pin: string) => void;
  onComplete?: (pin: string) => void;
  onCancel?: () => void;
  confirmMode?: boolean;
  isConfirmMode?: boolean; // Requires double entry for registration / change
  error?: string | null;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

const SPRING_CONFIG = {
  damping: 15,
  stiffness: 300,
  mass: 0.5
};

interface PinKeyProps {
  digit: string;
  onPress: (digit: string) => void;
}

const PinKey: React.FC<PinKeyProps> = ({ digit, onPress }) => {
  if (digit === '') {
    return <View className="w-18 h-18" />;
  }

  const isBackspace = digit === '⌫';
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);

  const handlePressIn = () => {
    translateY.value = withSpring(2, SPRING_CONFIG);
    scale.value = withSpring(0.96, SPRING_CONFIG);
  };

  const handlePressOut = () => {
    translateY.value = withSpring(0, SPRING_CONFIG);
    scale.value = withSpring(1, SPRING_CONFIG);
  };

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateY: translateY.value },
        { scale: scale.value }
      ]
    };
  });

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isBackspace ? 'Backspace' : `Digit ${digit}`}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => onPress(digit)}
        className={`w-18 h-18 rounded-2xl items-center justify-center border shadow-md ${
          isBackspace
            ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 border-b-4 border-b-slate-300 dark:border-b-slate-950'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-300 dark:border-b-slate-950'
        }`}
      >
        {isBackspace ? (
          <Ionicons name="backspace-outline" size={24} color="#64748B" />
        ) : (
          <Text className="text-slate-900 dark:text-white font-black text-2xl tracking-tight">
            {digit}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
};

export const PinPad: React.FC<PinPadProps> = ({
  title = 'Enter Security PIN',
  subtitle = 'Authorize transaction with your 4-digit code',
  onSuccess,
  onComplete,
  onCancel,
  confirmMode = false,
  isConfirmMode = false,
  error = null
}) => {
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = error || localError;
  const isDoubleEntry = isConfirmMode || confirmMode;
  const triggerSuccess = onComplete || onSuccess || (() => {});

  const handleDigit = (digit: string) => {
    setLocalError(null);

    if (digit === '⌫') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }

    if (pin.length >= 4) return;

    const nextPin = pin + digit;
    setPin(nextPin);

    if (nextPin.length === 4) {
      if (isDoubleEntry && !confirmStep) {
        setFirstPin(nextPin);
        setConfirmStep(true);
        setPin('');
      } else if (isDoubleEntry && confirmStep) {
        if (nextPin === firstPin) {
          triggerSuccess(nextPin);
        } else {
          setLocalError('PINs do not match. Please try again.');
          setPin('');
          setFirstPin(null);
          setConfirmStep(false);
        }
      } else {
        triggerSuccess(nextPin);
      }
    }
  };

  return (
    <View className="items-center w-full max-w-xs mx-auto">
      {/* 3D Security Emblem */}
      <View className="w-14 h-14 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/30 border-b-4 border-b-indigo-700/40 items-center justify-center mb-3 shadow-md">
        <Ionicons name="shield-checkmark" size={26} color="#6366F1" />
      </View>

      <Text className="text-slate-900 dark:text-white text-xl font-black tracking-tight mb-1 text-center">
        {confirmStep ? 'Confirm Security PIN' : title}
      </Text>
      <Text className="text-slate-500 dark:text-slate-400 text-xs mb-6 text-center font-medium px-2">
        {confirmStep ? 'Re-enter your 4-digit PIN to confirm' : subtitle}
      </Text>

      {/* 3D Embossed PIN Dots */}
      <View className="flex-row items-center gap-4 mb-6">
        {[0, 1, 2, 3].map((index) => {
          const isFilled = pin.length > index;
          return (
            <View
              key={index}
              className={`w-5 h-5 rounded-full items-center justify-center ${
                displayError
                  ? 'bg-rose-500 ring-4 ring-rose-500/25 shadow-md shadow-rose-500'
                  : isFilled
                  ? 'bg-indigo-600 dark:bg-indigo-500 ring-4 ring-indigo-500/30 shadow-md shadow-indigo-600'
                  : 'bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700'
              }`}
            >
              {isFilled && !displayError && (
                <View className="w-2 h-2 rounded-full bg-white/70" />
              )}
            </View>
          );
        })}
      </View>

      {/* Error Message */}
      {displayError ? (
        <View className="flex-row items-center bg-rose-500/10 border border-rose-500/25 px-3.5 py-1.5 rounded-full mb-4">
          <Ionicons name="alert-circle" size={14} color="#F43F5E" style={{ marginRight: 5 }} />
          <Text
            accessibilityLiveRegion="assertive"
            className="text-rose-500 dark:text-rose-400 text-xs font-bold text-center"
          >
            {displayError}
          </Text>
        </View>
      ) : null}

      {/* 3D Physical Keypad */}
      <View className="flex-row flex-wrap w-64 justify-between gap-y-3">
        {DIGITS.map((digit, index) => (
          <PinKey key={index} digit={digit} onPress={handleDigit} />
        ))}
      </View>

      {/* Cancel Action */}
      {onCancel && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Cancel PIN entry"
          onPress={onCancel}
          className="mt-6 py-2 px-4 active:opacity-75"
        >
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
            Cancel
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};
