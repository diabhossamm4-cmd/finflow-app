import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, TextInputProps } from 'react-native';

interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  isPassword?: boolean;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  isPassword = false,
  style,
  ...props
}) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <View style={{ marginBottom: 16, width: '100%' }}>
      <Text style={{ color: '#94A3B8', fontSize: 14, fontWeight: '500', marginBottom: 6 }}>
        {label}
      </Text>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: '#1E293B',
          borderRadius: 8,
          borderWidth: 1,
          borderColor: error ? '#EF4444' : '#334155',
          paddingHorizontal: 12
        }}
      >
        <TextInput
          placeholderTextColor="#64748B"
          secureTextEntry={isPassword && !showPassword}
          autoCapitalize="none"
          style={[
            {
              flex: 1,
              color: '#FFFFFF',
              fontSize: 16,
              paddingVertical: 12
            },
            style
          ]}
          {...props}
        />

        {isPassword && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword(!showPassword)}
            style={{ padding: 6 }}
          >
            <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '500' }}>
              {showPassword ? 'Hide' : 'Show'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: '#EF4444', fontSize: 12, marginTop: 4 }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
};
