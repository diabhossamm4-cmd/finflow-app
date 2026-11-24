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
        <View className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          {/* Subtle Ambient Glow */}
          <View className="absolute -right-16 -top-16 w-44 h-44 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          <View className="absolute -left-16 -bottom-16 w-44 h-44 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Header */}
          <View className="mb-6 items-center">
            <View className="w-14 h-14 rounded-2xl bg-indigo-600/15 border border-indigo-500/30 items-center justify-center mb-2.5 shadow-md shadow-indigo-600/20">
              <Text className="text-xl font-black text-indigo-400">FF</Text>
            </View>
            <Text className="text-2xl font-black text-white tracking-tight">
              Create Account
            </Text>

            {/* Stepper Indicator */}
            <View className="flex-row items-center gap-2 mt-3">
              <View
                className={`h-1.5 rounded-full transition-all ${
                  step === 'profile' ? 'w-8 bg-indigo-500' : 'w-4 bg-indigo-600'
                }`}
              />
              <View
                className={`h-1.5 rounded-full transition-all ${
                  step === 'pin' ? 'w-8 bg-indigo-500' : 'w-4 bg-slate-800'
                }`}
              />
            </View>
            <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-2">
              {step === 'profile' ? 'Step 1: Credentials' : 'Step 2: 4-Digit Security PIN'}
            </Text>
          </View>

          {/* Server Error Banner */}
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

          {step === 'profile' ? (
            <View>
              <Input
                label="Full Legal Name"
                placeholder="e.g. Robert California"
                autoComplete="name"
                leftIcon="person-outline"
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
                placeholder="Min. 8 chars (letters, digits, symbols)"
                isPassword
                autoComplete="new-password"
                leftIcon="lock-closed-outline"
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
                leftIcon="shield-checkmark-outline"
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }}
                error={errors.confirmPassword}
              />

              <Button
                title="Continue to PIN Setup →"
                onPress={handleProceedToPin}
                className="mt-3 w-full shadow-lg shadow-indigo-600/30"
              />

              <View className="flex-row justify-center items-center mt-6">
                <Text className="text-slate-400 text-xs font-medium">
                  Already have an account?{' '}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Navigate to login"
                  onPress={() => router.push('/(auth)/login')}
                  className="py-1 px-1 active:opacity-75"
                >
                  <Text className="text-indigo-400 text-xs font-bold">
                    Sign In →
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
                  Initializing ledger accounts & multi-currency wallets...
                </Text>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
