import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, TextInputProps } from 'react-native';

interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  isPassword?: boolean;
  className?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  isPassword = false,
  className = '',
  ...props
}) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <View className="mb-4 w-full">
      <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 ml-0.5">
        {label}
      </Text>

      <View
        className={`flex-row items-center bg-white dark:bg-slate-900/90 rounded-xl border px-3.5 shadow-sm dark:shadow-none ${
          error
            ? 'border-rose-500/80 bg-rose-50 dark:bg-rose-500/5'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <TextInput
          placeholderTextColor="#64748B"
          secureTextEntry={isPassword && !showPassword}
          autoCapitalize="none"
          className={`flex-1 text-slate-900 dark:text-white text-base py-3.5 font-medium ${className}`}
          {...props}
        />

        {isPassword && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword(!showPassword)}
            className="p-1.5 ml-1 rounded-lg active:bg-slate-100 dark:active:bg-slate-800"
          >
            <Text className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {showPassword ? 'Hide' : 'Show'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          className="text-xs text-rose-400 mt-1.5 font-medium ml-1"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
};
