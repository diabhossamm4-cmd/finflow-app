import { apiClient } from './client';
import {
  ExchangeQuoteRequestDto,
  ExchangeQuoteResponseDto,
  ExecuteExchangeRequestDto,
  ExecuteExchangeResponseDto
} from '../../types/exchange.types';
import { normalizeApiError } from '../../utils/error-mapping';
import { FinancialRecoveryStorage } from '../storage/financial-recovery-storage';

/**
 * Dedicated Exchange & FX API Service
 * Interacts with Phase 2 NestJS Backend Exchange endpoints:
 * - GET  /api/exchange/rates
 * - POST /api/exchange/quote
 * - POST /api/exchange
 */
export class ExchangeApi {
  /**
   * Retrieves mid-market exchange rates.
   * GET /api/exchange/rates
   */
  static async getRates(): Promise<Record<string, string>> {
    try {
      const response = await apiClient.get<Record<string, string>>('/api/exchange/rates');
      return response.data;
    } catch (err: any) {
      throw normalizeApiError(err);
    }
  }

  /**
   * Creates a deterministic 60-second exchange quote.
   * POST /api/exchange/quote
   */
  static async createQuote(dto: ExchangeQuoteRequestDto): Promise<ExchangeQuoteResponseDto> {
    try {
      const response = await apiClient.post<ExchangeQuoteResponseDto>('/api/exchange/quote', dto);
      return response.data;
    } catch (err: any) {
      throw normalizeApiError(err);
    }
  }

  /**
   * Executes atomic currency conversion against a valid quote.
   * POST /api/exchange
   * Header: Idempotency-Key
   */
  static async executeExchange(
    dto: ExecuteExchangeRequestDto,
    idempotencyKey: string
  ): Promise<ExecuteExchangeResponseDto> {
    try {
      const response = await apiClient.post<ExecuteExchangeResponseDto>('/api/exchange', dto, {
        headers: {
          'Idempotency-Key': idempotencyKey
        }
      });
      return response.data;
    } catch (err: any) {
      throw normalizeApiError(err);
    }
  }

  /**
   * Executes atomic exchange guarded by FinancialRecoveryStorage.
   */
  static async executeGuardedExchange(
    dto: ExecuteExchangeRequestDto,
    idempotencyKey: string
  ): Promise<ExecuteExchangeResponseDto> {
    return FinancialRecoveryStorage.executeGuardedMutation<ExecuteExchangeResponseDto>({
      type: 'EXCHANGE',
      idempotencyKey,
      payload: dto,
      dispatch: () => ExchangeApi.executeExchange(dto, idempotencyKey)
    });
  }
}
