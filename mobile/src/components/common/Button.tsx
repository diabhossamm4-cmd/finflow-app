import React from 'react';
import {
  Pressable,
  Text,
  ActivityIndicator,
  PressableProps,
  View,
  StyleSheet
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring
} from 'react-native-reanimated';

interface ButtonProps extends PressableProps {
  title: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  isLoading?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

const SPRING_CONFIG = {
  damping: 15,
  stiffness: 300,
  mass: 0.5
};

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  isLoading = false,
  disabled,
  className = '',
  icon,
  onPress,
  ...props
}) => {
  const isDisabled = disabled || isLoading;
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);

  const handlePressIn = () => {
    if (isDisabled) return;
    translateY.value = withSpring(variant === 'ghost' ? 1 : 2.5, SPRING_CONFIG);
    scale.value = withSpring(0.985, SPRING_CONFIG);
  };

  const handlePressOut = () => {
    if (isDisabled) return;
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

  let baseStyles = 'min-h-[52px] py-3.5 px-6 rounded-2xl items-center justify-center flex-row';
  let variantStyles = '';
  let textStyles = 'text-sm sm:text-base font-extrabold tracking-tight';

  switch (variant) {
    case 'secondary':
      variantStyles =
        'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 border-b-4 border-b-slate-300 dark:border-b-slate-950 shadow-sm';
      textStyles += ' text-slate-800 dark:text-slate-100';
      break;
    case 'outline':
      variantStyles =
        'bg-transparent border border-indigo-500/40 border-b-4 border-b-indigo-500/60 shadow-sm';
      textStyles += ' text-indigo-600 dark:text-indigo-400';
      break;
    case 'danger':
      variantStyles =
        'bg-rose-600 border border-rose-500 border-b-4 border-b-rose-800 shadow-md shadow-rose-600/30';
      textStyles += ' text-white font-black';
      break;
    case 'ghost':
      variantStyles = 'bg-transparent';
      textStyles += ' text-slate-700 dark:text-slate-300 font-bold';
      break;
    case 'primary':
    default:
      variantStyles =
        'bg-indigo-600 border border-indigo-500 border-b-4 border-b-indigo-800 shadow-lg shadow-indigo-600/30';
      textStyles += ' text-white font-black';
      break;
  }

  if (isDisabled && !isLoading) {
    variantStyles =
      'bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 border-b-2 opacity-50';
    textStyles = 'text-slate-400 dark:text-slate-500 font-medium';
  }

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled, busy: isLoading }}
        disabled={isDisabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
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
      </Pressable>
    </Animated.View>
  );
};
