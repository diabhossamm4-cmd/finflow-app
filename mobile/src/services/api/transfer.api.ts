import { apiClient } from './client';
import { normalizeApiError } from '../../utils/error-mapping';
import {
  CreateTransferRequestDto,
  TransferExecutionResponse,
  TransferHistoryResponse,
  TransferDetailResponse,
  ListTransfersParams
} from '../../types/transfer.types';
import { FinancialRecoveryStorage } from '../storage/financial-recovery-storage';

/**
 * Production Transfer API Client
 * Handles atomic money transfers with Idempotency-Key headers and history pagination.
 */
export const TransferApi = {
  /**
   * Executes atomic money transfer with 4-digit PIN authorization and idempotency protection.
   *
   * CRITICAL FINANCIAL SAFETY:
   * Requires a non-empty idempotencyKey header.
   */
  async executeTransfer(
    dto: CreateTransferRequestDto,
    idempotencyKey: string
  ): Promise<TransferExecutionResponse> {
    try {
      if (!idempotencyKey || typeof idempotencyKey !== 'string') {
        throw new Error('IDEMPOTENCY_ERROR: Valid Idempotency-Key is required for transfer execution');
      }

      const response = await apiClient.post<TransferExecutionResponse>('/api/transfers', dto, {
        headers: {
          'Idempotency-Key': idempotencyKey.trim()
        }
      });
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Executes atomic money transfer guarded by FinancialRecoveryStorage.
   * Ensures pre-dispatch durable persistence, Turn-0 lock acquisition, and response identity verification.
   */
  async executeGuardedTransfer(
    dto: CreateTransferRequestDto,
    idempotencyKey: string
  ): Promise<TransferExecutionResponse> {
    const { pin, ...sanitizedPayload } = dto;
    return FinancialRecoveryStorage.executeGuardedMutation<TransferExecutionResponse>({
      type: 'TRANSFER',
      idempotencyKey,
      payload: sanitizedPayload,
      dispatch: () => TransferApi.executeTransfer(dto, idempotencyKey)
    });
  },

  /**
   * Retrieves transfer history with offset pagination.
   */
  async listTransfers(params?: ListTransfersParams): Promise<TransferHistoryResponse> {
    try {
      const response = await apiClient.get<TransferHistoryResponse>('/api/transfers', {
        params: {
          limit: params?.limit ?? 20,
          offset: params?.offset ?? 0
        }
      });
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Retrieves a single transfer by ID with user ownership check.
   */
  async getTransferById(id: string): Promise<TransferDetailResponse> {
    try {
      const response = await apiClient.get<TransferDetailResponse>(`/api/transfers/${id}`);
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }
};
