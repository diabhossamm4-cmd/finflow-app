import { CurrencyCode } from './money.types';

export type TransferStatus = 'COMPLETED' | 'PENDING' | 'FAILED';

/**
 * Transfer entity contract matching backend TransferResponseDto
 */
export interface TransferDto {
  id: string;
  transfer_id?: string;
  userId: string;
  user_id?: string;
  beneficiaryId: string;
  beneficiary_id?: string;
  beneficiaryName: string;
  beneficiary_name?: string;
  sourceCurrency: string;
  source_currency?: string;
  targetCurrency: string;
  target_currency?: string;
  currency: string;
  amountCents: string;
  amount_cents?: number;
  feeCents: string;
  fee_cents?: number;
  targetAmountCents: string;
  target_amount_cents?: number;
  exchangeRate: string;
  exchange_rate?: number;
  status: TransferStatus;
  reference: string | null;
  idempotencyKey: string | null;
  idempotency_key?: string | null;
  createdAt: string;
  created_at?: string;
  updatedAt: string;
  updated_at?: string;
}

/**
 * Request body for POST /api/transfers
 */
export interface CreateTransferRequestDto {
  beneficiaryId: string;
  currency: CurrencyCode;
  amountCents: string;
  pin: string;
  reference?: string;
}

/**
 * Runtime response body for POST /api/transfers (HTTP 201)
 */
export interface TransferExecutionResponse {
  success: boolean;
  transfer: TransferDto;
  balances: Array<{
    currency: string;
    amount_cents: number;
    amountCents: string;
  }>;
}

/**
 * Runtime response body for GET /api/transfers
 */
export interface TransferHistoryResponse {
  transfers: TransferDto[];
}

/**
 * Runtime response body for GET /api/transfers/:id
 */
export interface TransferDetailResponse {
  transfer: TransferDto;
}

/**
 * Pagination query parameters
 */
export interface ListTransfersParams {
  limit?: number;
  offset?: number;
}
