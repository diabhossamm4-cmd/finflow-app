import { BiometricAuthResult } from '../../types/auth.types';

let LocalAuthentication: any = null;
try {
  LocalAuthentication = require('expo-local-authentication');
} catch {
  LocalAuthentication = null;
}

/**
 * Biometric Authentication Service
 * Uses hardware FaceID / TouchID / BiometricPrompt to unlock stored device session.
 * Never stores or transmits biometric credentials.
 */
export const BiometricsService = {
  /**
   * Checks if device hardware supports biometric authentication.
   */
  async isHardwareAvailable(): Promise<boolean> {
    if (!LocalAuthentication || typeof LocalAuthentication.hasHardwareAsync !== 'function') {
      return false;
    }
    try {
      return await LocalAuthentication.hasHardwareAsync();
    } catch {
      return false;
    }
  },

  /**
   * Checks if user has enrolled biometrics (FaceID/Fingerprint) on the device.
   */
  async isEnrolled(): Promise<boolean> {
    if (!LocalAuthentication || typeof LocalAuthentication.isEnrolledAsync !== 'function') {
      return false;
    }
    try {
      return await LocalAuthentication.isEnrolledAsync();
    } catch {
      return false;
    }
  },

  /**
   * Prompts user for biometric verification.
   * IMPORTANT: Biometric success unlocks the local tokens stored in SecureStore;
   * it does not replace backend token verification.
   */
  async authenticate(promptMessage = 'Unlock FinFlow with Biometrics'): Promise<BiometricAuthResult> {
    const hasHardware = await this.isHardwareAvailable();
    const isEnrolled = await this.isEnrolled();

    if (!hasHardware || !isEnrolled) {
      return {
        success: false,
        error: 'Biometric authentication is not supported or not enrolled on this device'
      };
    }

    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage,
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
        fallbackLabel: 'Use Password'
      });

      if (result.success) {
        return { success: true };
      }

      if (result.error === 'user_cancel' || result.error === 'system_cancel' || result.error === 'app_cancel') {
        return { success: false, cancelled: true };
      }

      return {
        success: false,
        error: result.error || 'Biometric authentication failed'
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'An error occurred during biometric authentication'
      };
    }
  }
};
