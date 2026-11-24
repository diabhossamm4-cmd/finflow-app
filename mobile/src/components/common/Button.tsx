import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, TouchableOpacityProps, View } from 'react-native';

interface ButtonProps extends TouchableOpacityProps {
  title: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  isLoading?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  isLoading = false,
  disabled,
  className = '',
  icon,
  ...props
}) => {
  const isDisabled = disabled || isLoading;

  let baseStyles = 'min-h-[52px] py-3.5 px-6 rounded-2xl items-center justify-center flex-row active:scale-[0.98]';
  let variantStyles = '';
  let textStyles = 'text-sm sm:text-base font-bold tracking-tight';

  switch (variant) {
    case 'secondary':
      variantStyles = 'bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 active:bg-slate-200 dark:active:bg-slate-750';
      textStyles += ' text-slate-800 dark:text-slate-100';
      break;
    case 'outline':
      variantStyles = 'bg-transparent border border-indigo-500/40 active:bg-indigo-50/60 dark:active:bg-indigo-500/10';
      textStyles += ' text-indigo-600 dark:text-indigo-400';
      break;
    case 'danger':
      variantStyles = 'bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/30 active:bg-rose-500/20';
      textStyles += ' text-rose-600 dark:text-rose-400';
      break;
    case 'ghost':
      variantStyles = 'bg-transparent active:bg-slate-100/80 dark:active:bg-slate-800/60';
      textStyles += ' text-slate-700 dark:text-slate-300';
      break;
    case 'primary':
    default:
      variantStyles = 'bg-indigo-600 active:bg-indigo-700 shadow-sm';
      textStyles += ' text-white font-extrabold';
      break;
  }

  if (isDisabled && !isLoading) {
    variantStyles = 'bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 opacity-50';
    textStyles = 'text-slate-400 dark:text-slate-500 font-medium';
  }

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
      disabled={isDisabled}
      className={`${baseStyles} ${variantStyles} ${className}`}
      {...props}
    >
      {isLoading ? (
        <ActivityIndicator color={variant === 'outline' ? '#6366F1' : '#FFFFFF'} size="small" />
      ) : (
        <View className="flex-row items-center justify-center">
          {icon && <View className="mr-2">{icon}</View>}
          <Text className={textStyles}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};
