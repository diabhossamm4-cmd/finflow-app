import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../src/stores/auth-store';

export default function IndexScreen() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuthStore();

  useEffect(() => {
    if (isLoading) return;

    if (isAuthenticated) {
      router.replace('/(tabs)');
    } else {
      router.replace('/(auth)/login');
    }
  }, [isAuthenticated, isLoading, router]);

  return (
    <View className="flex-1 justify-center items-center bg-slate-950 px-6 relative overflow-hidden">
      <View className="absolute w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <View className="w-18 h-18 rounded-3xl bg-indigo-600/15 border border-indigo-500/30 items-center justify-center mb-4 shadow-xl shadow-indigo-600/25">
        <Text className="text-3xl font-black text-indigo-400 tracking-tighter">FF</Text>
      </View>
      <Text className="text-white text-3xl font-black tracking-tight mb-1">
        FinFlow
      </Text>
      <Text className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">
        Institutional Multi-Currency
      </Text>
      <ActivityIndicator size="small" color="#6366F1" />
    </View>
  );
}
