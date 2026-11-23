import { apiClient } from './client';
import { WalletResponseDto, DepositDto, DepositResponseDto } from '../../types/wallet.types';
import { normalizeApiError } from '../../utils/error-mapping';
import { FinancialRecoveryStorage } from '../storage/financial-recovery-storage';

/**
 * Dedicated Wallet API Service
 * Consumes Phase 2 Backend:
 * - GET  /api/wallet
 * - POST /api/wallet/deposit
 */
export class WalletApi {
  /**
   * Retrieves user wallet and currency balances.
   * Authenticated via JWT Authorization header injected by apiClient interceptor.
   */
  static async getWallet(): Promise<WalletResponseDto> {
    try {
      const response = await apiClient.get<WalletResponseDto>('/api/wallet');
      return response.data;
    } catch (err: any) {
      throw normalizeApiError(err);
    }
  }

  /**
   * Executes atomic deposit into user wallet.
   * Requires cryptographically secure Idempotency-Key.
   */
  static async deposit(dto: DepositDto, idempotencyKey: string): Promise<DepositResponseDto> {
    try {
      const response = await apiClient.post<DepositResponseDto>('/api/wallet/deposit', dto, {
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
   * Executes atomic deposit guarded by FinancialRecoveryStorage.
   */
  static async executeGuardedDeposit(
    dto: DepositDto,
    idempotencyKey: string
  ): Promise<DepositResponseDto> {
    return FinancialRecoveryStorage.executeGuardedMutation<DepositResponseDto>({
      type: 'DEPOSIT',
      idempotencyKey,
      payload: dto,
      dispatch: () => WalletApi.deposit(dto, idempotencyKey)
    });
  }
}
