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
    <View className="flex-1 justify-center items-center bg-slate-950">
      <View className="w-16 h-16 rounded-3xl bg-indigo-600/10 border border-indigo-500/20 items-center justify-center mb-4">
        <Text className="text-3xl font-black text-indigo-400">FF</Text>
      </View>
      <Text className="text-white text-2xl font-black tracking-tight mb-4">
        FinFlow
      </Text>
      <ActivityIndicator size="large" color="#6366F1" />
    </View>
  );
}
