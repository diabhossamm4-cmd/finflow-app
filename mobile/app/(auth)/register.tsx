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
      style={{ flex: 1, backgroundColor: '#0F172A' }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingVertical: 40
        }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={{ marginBottom: 28, alignItems: 'center' }}>
          <Text style={{ color: '#3B82F6', fontSize: 28, fontWeight: '800' }}>
            Create FinFlow Account
          </Text>
          <Text style={{ color: '#94A3B8', fontSize: 14, marginTop: 4 }}>
            {step === 'profile'
              ? 'Step 1 of 2: Profile & Credentials'
              : 'Step 2 of 2: Create 4-Digit Security PIN'}
          </Text>
        </View>

        {/* Server Error Banner */}
        {serverError ? (
          <View
            accessibilityLiveRegion="assertive"
            style={{
              backgroundColor: '#451A1A',
              borderColor: '#EF4444',
              borderWidth: 1,
              borderRadius: 8,
              padding: 12,
              marginBottom: 20
            }}
          >
            <Text style={{ color: '#FCA5A5', fontSize: 14, textAlign: 'center' }}>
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
              style={{ marginTop: 12 }}
            />

            <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 24 }}>
              <Text style={{ color: '#94A3B8', fontSize: 14 }}>
                Already have an account?{' '}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Navigate to login"
                onPress={() => router.push('/(auth)/login')}
              >
                <Text style={{ color: '#3B82F6', fontSize: 14, fontWeight: '600' }}>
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
              <Text style={{ color: '#3B82F6', textAlign: 'center', marginTop: 16 }}>
                Creating account & multi-currency wallets...
              </Text>
            ) : null}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
