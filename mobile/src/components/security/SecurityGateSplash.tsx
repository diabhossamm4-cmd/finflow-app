import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';

interface SecurityGateSplashProps {
  testID?: string;
  message?: string;
}

export const SecurityGateSplash: React.FC<SecurityGateSplashProps> = ({
  testID = 'security-gate-splash',
  message = 'Verifying security integrity and transaction state...'
}) => {
  return (
    <View
      testID={testID}
      className="flex-1 items-center justify-center bg-slate-900 px-6"
    >
      <View className="mb-6 h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 shadow-lg">
        <Text className="text-2xl font-bold text-white">FF</Text>
      </View>

      <ActivityIndicator size="large" color="#6366f1" className="mb-4" />

      <Text className="text-lg font-semibold text-white">FinFlow Security Gate</Text>
      <Text className="mt-2 text-center text-sm text-slate-400">{message}</Text>
    </View>
  );
};
