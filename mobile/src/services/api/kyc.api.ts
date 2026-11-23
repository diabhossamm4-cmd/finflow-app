import { apiClient } from './client';
import { KycStatusResponseDto, KycSubmitDto, KycSubmitResponseDto } from '../../types/kyc.types';

/**
 * KYC API Service
 * Interacts directly with FinFlow Phase 2 NestJS backend KYC routes:
 * - GET  /api/kyc/status: Retrieves tier, verification status, masked doc ref, and tiered limits.
 * - POST /api/kyc/submit: Submits document verification payload (simulated instant approval).
 *
 * CRITICAL ARCHITECTURAL CONSTRAINTS:
 * 1. POST /api/kyc/submit is intentionally non-idempotent on backend and does NOT send an Idempotency-Key.
 * 2. All responses return monetary limits as strings representing integer minor units (BigInt).
 */
export const KycApi = {
  /**
   * Retrieves real-time KYC status and multi-currency transaction limit usage.
   * GET /api/kyc/status
   */
  async getStatus(): Promise<KycStatusResponseDto> {
    const response = await apiClient.get<KycStatusResponseDto>('/api/kyc/status');
    return response.data;
  },

  /**
   * Submits government ID document for verification.
   * POST /api/kyc/submit
   */
  async submitKyc(payload: KycSubmitDto): Promise<KycSubmitResponseDto> {
    const response = await apiClient.post<KycSubmitResponseDto>('/api/kyc/submit', {
      documentType: payload.documentType,
      documentNumber: payload.documentNumber.trim()
    });
    return response.data;
  }
};
