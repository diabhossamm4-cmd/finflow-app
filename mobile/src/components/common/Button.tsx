import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, TouchableOpacityProps } from 'react-native';

interface ButtonProps extends TouchableOpacityProps {
  title: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  isLoading?: boolean;
  className?: string;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  isLoading = false,
  disabled,
  className = '',
  ...props
}) => {
  const isDisabled = disabled || isLoading;

  let baseStyles = 'min-h-[50px] py-3.5 px-6 rounded-xl items-center justify-center flex-row';
  let variantStyles = '';
  let textStyles = 'text-base font-bold tracking-wide';

  switch (variant) {
    case 'secondary':
      variantStyles = 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 active:bg-slate-200 dark:active:bg-slate-700';
      textStyles += ' text-slate-800 dark:text-slate-200';
      break;
    case 'outline':
      variantStyles = 'bg-transparent border border-indigo-500/50 active:bg-indigo-50 dark:active:bg-indigo-500/10';
      textStyles += ' text-indigo-600 dark:text-indigo-400';
      break;
    case 'danger':
      variantStyles = 'bg-rose-600 active:bg-rose-700';
      textStyles += ' text-white';
      break;
    case 'ghost':
      variantStyles = 'bg-transparent active:bg-slate-100 dark:active:bg-slate-800/60';
      textStyles += ' text-slate-700 dark:text-slate-300';
      break;
    case 'primary':
    default:
      variantStyles = 'bg-indigo-600 active:bg-indigo-700';
      textStyles += ' text-white';
      break;
  }

  if (isDisabled && !isLoading) {
    variantStyles = 'bg-slate-850 border border-slate-800 opacity-50';
    textStyles = 'text-slate-500 font-semibold';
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
        <ActivityIndicator color={variant === 'outline' ? '#818cf8' : '#ffffff'} size="small" />
      ) : (
        <Text className={textStyles}>{title}</Text>
      )}
    </TouchableOpacity>
  );
};
