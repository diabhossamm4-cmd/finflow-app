import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  isPassword?: boolean;
  className?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  rightElement?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  isPassword = false,
  className = '',
  leftIcon,
  rightElement,
  ...props
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View className="mb-4 w-full">
      <View className="flex-row justify-between items-center mb-1.5 px-0.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </Text>
      </View>

      <View
        className={`flex-row items-center bg-white dark:bg-slate-900/90 rounded-2xl border px-4 py-0.5 shadow-sm dark:shadow-none transition-all ${
          error
            ? 'border-rose-500/80 bg-rose-50/50 dark:bg-rose-500/5'
            : isFocused
            ? 'border-indigo-500 ring-2 ring-indigo-500/20'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        {leftIcon && (
          <Ionicons
            name={leftIcon}
            size={18}
            color={error ? '#F43F5E' : isFocused ? '#6366F1' : '#94A3B8'}
            style={{ marginRight: 10 }}
          />
        )}

        <TextInput
          placeholderTextColor="#94A3B8"
          secureTextEntry={isPassword && !showPassword}
          autoCapitalize="none"
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          className={`flex-1 text-slate-900 dark:text-white text-base py-3.5 font-medium ${className}`}
          {...props}
        />

        {rightElement}

        {isPassword && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword(!showPassword)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className="p-1 rounded-lg active:opacity-60"
          >
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color="#64748B"
            />
          </TouchableOpacity>
        )}
      </View>

      {error ? (
        <View className="flex-row items-center mt-1.5 ml-1">
          <Ionicons name="alert-circle" size={13} color="#F43F5E" style={{ marginRight: 4 }} />
          <Text
            accessibilityLiveRegion="polite"
            className="text-xs text-rose-500 dark:text-rose-400 font-semibold"
          >
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
};
