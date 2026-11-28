import { apiClient } from './client';
import { normalizeApiError } from '../../utils/error-mapping';

export const EmailVerificationApi = {
  /**
   * Dispatches a single-use 6-digit challenge code to the user's email.
   */
  async requestVerification(): Promise<{ success: boolean; message: string; expiresInSeconds: number }> {
    try {
      const response = await apiClient.post<{ success: boolean; message: string; expiresInSeconds: number }>(
        '/api/auth/verify/request'
      );
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Submits 6-digit verification code to verify email.
   */
  async verifyEmail(code: string): Promise<{ success: boolean; emailVerified: boolean }> {
    try {
      const response = await apiClient.post<{ success: boolean; emailVerified: boolean }>(
        '/api/auth/verify',
        { code: code.trim() }
      );
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }
};
