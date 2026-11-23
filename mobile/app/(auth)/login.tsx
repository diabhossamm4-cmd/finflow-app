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
        {/* Brand Header */}
        <View style={{ marginBottom: 36, alignItems: 'center' }}>
          <Text style={{ color: '#3B82F6', fontSize: 32, fontWeight: '800', letterSpacing: 0.5 }}>
            FinFlow
          </Text>
          <Text style={{ color: '#94A3B8', fontSize: 16, marginTop: 6 }}>
            Sign in to access your multi-currency wallet
          </Text>
        </View>

        {/* Global Server Error Banner */}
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

        {/* Form Fields */}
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
          placeholder="Enter your password"
          isPassword
          autoComplete="password"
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
          style={{ marginTop: 8 }}
        />

        {/* Biometrics Shortcut Button if enabled */}
        {biometricsEnabled ? (
          <Button
            title="Unlock with Biometrics"
            variant="outline"
            onPress={handleBiometricUnlock}
            style={{ marginTop: 12 }}
          />
        ) : null}

        {/* Navigation Link to Registration */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 32 }}>
          <Text style={{ color: '#94A3B8', fontSize: 14 }}>
            Don't have an account?{' '}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Navigate to registration"
            onPress={() => router.push('/(auth)/register')}
          >
            <Text style={{ color: '#3B82F6', fontSize: 14, fontWeight: '600' }}>
              Create Account
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
