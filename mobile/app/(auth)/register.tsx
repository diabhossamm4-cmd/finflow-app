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
import { Input } from '../../src/components/common/Input';
import { Button } from '../../src/components/common/Button';
import { PinPad } from '../../src/components/security/PinPad';
import { useAuthStore } from '../../src/stores/auth-store';
import { validateRegisterForm } from '../../src/utils/validation';
import { AppError } from '../../src/types/api.types';

export default function RegisterScreen() {
  const router = useRouter();
  const register = useAuthStore((state) => state.register);

  // Form State
  const [step, setStep] = useState<'profile' | 'pin'>('profile');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Proceed to Security PIN setup
  const handleProceedToPin = () => {
    setServerError(null);
    const validation = validateRegisterForm({
      fullName,
      email,
      password,
      confirmPassword
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setStep('pin');
  };

  // Step 2: Complete Registration with Confirmed PIN
  const handleCompleteRegistration = async (confirmedPin: string) => {
    setServerError(null);
    setIsSubmitting(true);

    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        pin: confirmedPin
      });

      // Session established; navigate directly to main dashboard
      router.replace('/(tabs)');
    } catch (err: any) {
      const appErr = err as AppError;
      if (appErr.isNetworkError) {
        setServerError('Network unavailable. Please check your internet connection.');
      } else if (appErr.statusCode === 409) {
        setServerError('An account with this email address already exists.');
        setStep('profile');
      } else {
        setServerError(appErr.message || 'Registration failed. Please try again.');
        setStep('profile');
      }
    } finally {
      setIsSubmitting(false);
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
        <View className="w-full max-w-md bg-slate-900/80 border border-slate-800/80 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-md">
          {/* Header */}
          <View className="mb-6 items-center">
            <View className="w-12 h-12 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 items-center justify-center mb-2.5">
              <Text className="text-xl font-black text-indigo-400">FF</Text>
            </View>
            <Text className="text-2xl font-extrabold text-white tracking-tight">
              Create Account
            </Text>
            <Text className="text-xs text-slate-400 mt-1 font-medium">
              {step === 'profile'
                ? 'Step 1 of 2: Profile & Credentials'
                : 'Step 2 of 2: Authorize 4-Digit Security PIN'}
            </Text>
          </View>

          {/* Server Error Banner */}
          {serverError ? (
            <View
              accessibilityLiveRegion="assertive"
              className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3.5 mb-5"
            >
              <Text className="text-xs font-semibold text-rose-300 text-center">
                {serverError}
              </Text>
            </View>
          ) : null}

          {step === 'profile' ? (
            <View>
              <Input
                label="Full Legal Name"
                placeholder="e.g. Robert California"
                autoComplete="name"
                value={fullName}
                onChangeText={(text) => {
                  setFullName(text);
                  if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: '' }));
                }}
                error={errors.fullName}
              />

              <Input
                label="Email Address"
                placeholder="name@example.com"
                keyboardType="email-address"
                autoComplete="email"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                }}
                error={errors.email}
              />

              <Input
                label="Password"
                placeholder="Min. 8 chars (A-Z, a-z, 0-9, symbol)"
                isPassword
                autoComplete="new-password"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                }}
                error={errors.password}
              />

              <Input
                label="Confirm Password"
                placeholder="Re-enter your password"
                isPassword
                autoComplete="new-password"
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }}
                error={errors.confirmPassword}
              />

              <Button
                title="Continue to PIN Setup"
                onPress={handleProceedToPin}
                className="mt-3 w-full"
              />

              <View className="flex-row justify-center items-center mt-6">
                <Text className="text-slate-400 text-sm font-medium">
                  Already have an account?{' '}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Navigate to login"
                  onPress={() => router.push('/(auth)/login')}
                  className="py-1 px-1 active:opacity-75"
                >
                  <Text className="text-indigo-400 text-sm font-bold">
                    Sign In
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View>
              <PinPad
                title="Set Security PIN"
                subtitle="Create your 4-digit PIN for authorizing financial transfers"
                isConfirmMode={true}
                onComplete={handleCompleteRegistration}
                onCancel={() => setStep('profile')}
              />

              {isSubmitting ? (
                <Text className="text-indigo-400 text-xs font-semibold text-center mt-4 animate-pulse">
                  Creating ledger accounts & multi-currency wallets...
                </Text>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
