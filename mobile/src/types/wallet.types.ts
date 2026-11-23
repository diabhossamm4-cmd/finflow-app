/**
 * FinFlow Phase 2 - Wallet & Multi-Currency Domain Types
 * Strict 1-to-1 match with Phase 2 Backend contracts.
 */

export type SupportedCurrency = 'USD' | 'EUR' | 'GBP' | 'EGP';

export interface WalletBalanceDto {
  currency: string;
  amountCents: string;
  formatted: string;
}

export interface WalletResponseDto {
  walletId: string;
  userId: string;
  status: string;
  balances: WalletBalanceDto[];
}

export interface DepositDto {
  currency: string;
  amountCents: string;
  idempotencyKey?: string;
}

export interface DepositResponseDto {
  success: boolean;
  transactionRef: string;
  currency: string;
  depositedAmountCents: string;
  currentBalanceCents: string;
  walletId: string;
  status: string;
  isCached?: boolean;
}
