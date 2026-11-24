import React, { useState } from 'react';
import {
  View,
  Text,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  TouchableOpacity
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Input } from '../../src/components/common/Input';
import { Button } from '../../src/components/common/Button';
import { useAuthStore } from '../../src/stores/auth-store';
import { usePreferencesStore } from '../../src/stores/preferences-store';
import { validateLoginForm } from '../../src/utils/validation';
import { BiometricsService } from '../../src/services/security/biometrics.service';
import { AppError } from '../../src/types/api.types';

export default function LoginScreen() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const biometricsEnabled = usePreferencesStore((state) => state.biometricsEnabled);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = async () => {
    setServerError(null);
    const validation = validateLoginForm({ email, password });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setIsSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      router.replace('/(tabs)');
    } catch (err: any) {
      const appErr = err as AppError;
      if (appErr.isNetworkError) {
        setServerError('Network unavailable. Please check your internet connection.');
      } else if (appErr.statusCode === 401) {
        setServerError('Incorrect email or password. Please try again.');
      } else if (appErr.statusCode === 429) {
        setServerError('Too many attempts. Please wait 60 seconds.');
      } else {
        setServerError(appErr.message || 'Authentication failed. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBiometricUnlock = async () => {
    setServerError(null);
    try {
      const bioRes = await BiometricsService.authenticate('Unlock FinFlow');
      if (bioRes.success) {
        await initializeAuth();
        if (useAuthStore.getState().isAuthenticated) {
          router.replace('/(tabs)');
        }
      } else if (bioRes.error) {
        setServerError(bioRes.error);
      }
    } catch {
      setServerError('Biometric verification failed.');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-slate-950"
    >
      <ScrollView
        contentContainerClassName="flex-grow justify-center items-center px-4 sm:px-6 py-10"
        keyboardShouldPersistTaps="handled"
      >
        {/* Responsive Card Container */}
        <View className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          {/* Subtle Ambient Glow */}
          <View className="absolute -right-16 -top-16 w-44 h-44 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          <View className="absolute -left-16 -bottom-16 w-44 h-44 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Brand Header */}
          <View className="mb-8 items-center">
            <View className="w-16 h-16 rounded-3xl bg-indigo-600/15 border border-indigo-500/30 items-center justify-center mb-3 shadow-lg shadow-indigo-600/20">
              <Text className="text-2xl font-black text-indigo-400 tracking-tighter">FF</Text>
            </View>
            <Text className="text-3xl font-black text-white tracking-tight">
              FinFlow
            </Text>
            <Text className="text-xs text-slate-400 mt-1 font-semibold uppercase tracking-wider text-center">
              Institutional Multi-Currency Wallet
            </Text>
          </View>

          {/* Global Server Error Banner */}
          {serverError ? (
            <View
              accessibilityLiveRegion="assertive"
              className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 mb-5 flex-row items-center"
            >
              <Ionicons name="alert-circle" size={16} color="#F43F5E" style={{ marginRight: 8 }} />
              <Text className="text-xs font-bold text-rose-300 flex-1">
                {serverError}
              </Text>
            </View>
          ) : null}

          {/* Form Fields */}
          <Input
            label="Email Address"
            placeholder="name@example.com"
            keyboardType="email-address"
            autoComplete="email"
            leftIcon="mail-outline"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
            }}
            error={errors.email}
          />

          <Input
            label="Password"
            placeholder="Enter your password"
            isPassword
            autoComplete="password"
            leftIcon="lock-closed-outline"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
            }}
            error={errors.password}
          />

          {/* Sign In Button */}
          <Button
            title="Sign In"
            onPress={handleLogin}
            isLoading={isSubmitting}
            className="mt-3 w-full shadow-lg shadow-indigo-600/30"
          />

          {/* Biometrics Shortcut Button if enabled */}
          {biometricsEnabled ? (
            <Button
              title="Unlock with Biometrics"
              variant="outline"
              icon={<Ionicons name="finger-print" size={18} color="#6366F1" />}
              onPress={handleBiometricUnlock}
              className="mt-3 w-full"
            />
          ) : null}

          {/* Divider */}
          <View className="flex-row items-center my-6">
            <View className="flex-1 h-[1px] bg-slate-800" />
            <Text className="mx-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">or</Text>
            <View className="flex-1 h-[1px] bg-slate-800" />
          </View>

          {/* Navigation Link to Registration */}
          <View className="flex-row justify-center items-center">
            <Text className="text-slate-400 text-xs font-medium">
              Don't have an account?{' '}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Navigate to registration"
              onPress={() => router.push('/(auth)/register')}
              className="py-1 px-1 active:opacity-75"
            >
              <Text className="text-indigo-400 text-xs font-bold">
                Create Account →
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
