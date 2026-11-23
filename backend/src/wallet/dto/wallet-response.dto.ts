/**
 * Wallet Response DTOs
 */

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
