import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmailVerificationApi } from '../../services/api/email-verification.api';
import { Button } from '../common/Button';
import { useAuthStore } from '../../stores/auth-store';

interface EmailVerificationModalProps {
  visible: boolean;
  onClose: () => void;
  userEmail?: string;
  onSuccess?: () => void;
}

export function EmailVerificationModal({
  visible,
  onClose,
  userEmail,
  onSuccess
}: EmailVerificationModalProps) {
  const [code, setCode] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean } | null>(null);
  const [isSent, setIsSent] = useState(false);

  const handleRequestCode = async () => {
    setIsSending(true);
    setFeedback(null);
    try {
      const res = await EmailVerificationApi.requestVerification();
      setIsSent(true);
      setFeedback({ message: res.message || 'Verification code sent to your email', isError: false });
    } catch (err: any) {
      setFeedback({ message: err.message || 'Failed to send verification code', isError: true });
    } finally {
      setIsSending(false);
    }
  };

  const handleVerify = async () => {
    if (code.trim().length !== 6) {
      setFeedback({ message: 'Please enter the 6-digit code', isError: true });
      return;
    }

    setIsVerifying(true);
    setFeedback(null);
    try {
      const res = await EmailVerificationApi.verifyEmail(code.trim());
      if (res.emailVerified) {
        // Update user state locally
        const currentUser = useAuthStore.getState().user;
        if (currentUser) {
          useAuthStore.setState({
            user: { ...currentUser, emailVerified: true }
          });
        }
        setFeedback({ message: 'Email successfully verified!', isError: false });
        if (onSuccess) onSuccess();
        setTimeout(() => {
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      setFeedback({ message: err.message || 'Invalid or expired verification code', isError: true });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/60 items-center justify-center p-4">
        <View className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl">
          {/* Header */}
          <View className="flex-row justify-between items-center mb-4">
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-xl bg-indigo-500/10 items-center justify-center mr-3">
                <Ionicons name="mail" size={20} color="#6366F1" />
              </View>
              <Text className="text-slate-900 dark:text-white text-base font-black tracking-tight">
                Verify Email
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close verification modal"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center"
            >
              <Ionicons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          <Text className="text-slate-500 dark:text-slate-400 text-xs mb-4 leading-relaxed">
            We will send a single-use 6-digit verification code to <Text className="font-bold text-slate-800 dark:text-slate-200">{userEmail}</Text>.
          </Text>

          {feedback && (
            <View
              className={`p-3 rounded-xl mb-4 border ${
                feedback.isError
                  ? 'bg-rose-500/10 border-rose-500/20'
                  : 'bg-emerald-500/10 border-emerald-500/20'
              }`}
            >
              <Text
                className={`text-xs font-semibold text-center ${
                  feedback.isError
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {feedback.message}
              </Text>
            </View>
          )}

          {!isSent ? (
            <Button
              title="Send Verification Code"
              onPress={handleRequestCode}
              isLoading={isSending}
              variant="primary"
            />
          ) : (
            <View>
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="123456"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                maxLength={6}
                className="bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-2xl p-4 text-center text-2xl font-black tracking-widest text-slate-900 dark:white mb-4"
              />

              <Button
                title="Verify Code"
                onPress={handleVerify}
                isLoading={isVerifying}
                variant="primary"
              />

              <TouchableOpacity
                onPress={handleRequestCode}
                disabled={isSending}
                className="mt-3 py-2 items-center"
              >
                <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                  Resend Code
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
