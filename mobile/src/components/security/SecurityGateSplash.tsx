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
      className="flex-1 items-center justify-center bg-slate-950 px-6 relative overflow-hidden"
    >
      {/* Ambient background glows */}
      <View className="absolute w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <View className="mb-6 h-18 w-18 items-center justify-center rounded-3xl bg-indigo-600/15 border border-indigo-500/30 shadow-xl shadow-indigo-600/25">
        <Text className="text-3xl font-black text-indigo-400 tracking-tighter">FF</Text>
      </View>

      <Text className="text-2xl font-black text-white tracking-tight mb-2">FinFlow</Text>
      <Text className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">
        Institutional Digital Banking
      </Text>

      <ActivityIndicator size="small" color="#6366F1" className="mb-4" />

      <Text className="text-center text-xs text-slate-400 font-medium max-w-xs">{message}</Text>
    </View>
  );
};
