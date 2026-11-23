import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, TouchableOpacityProps, View } from 'react-native';

interface ButtonProps extends TouchableOpacityProps {
  title: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  isLoading = false,
  disabled,
  style,
  ...props
}) => {
  const isDisabled = disabled || isLoading;

  let bgStyle = { backgroundColor: '#3B82F6' };
  let textColor = '#FFFFFF';

  if (variant === 'secondary') {
    bgStyle = { backgroundColor: '#1E293B' };
    textColor = '#94A3B8';
  } else if (variant === 'outline') {
    bgStyle = { backgroundColor: 'transparent' };
    textColor = '#3B82F6';
  } else if (variant === 'danger') {
    bgStyle = { backgroundColor: '#EF4444' };
    textColor = '#FFFFFF';
  }

  if (isDisabled && !isLoading) {
    bgStyle = { backgroundColor: '#334155' };
    textColor = '#64748B';
  }

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
      disabled={isDisabled}
      style={[
        {
          paddingVertical: 14,
          paddingHorizontal: 24,
          borderRadius: 8,
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 48
        },
        bgStyle,
        style
      ]}
      {...props}
    >
      {isLoading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <Text style={{ color: textColor, fontSize: 16, fontWeight: '600' }}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};
