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

/**
 * Formats minor units (cents / integer units) to a formatted decimal string (e.g. 10050n -> "100.50").
 * Guarantees zero floating-point math inaccuracies (IEEE-754).
 */
export function formatMinorUnits(cents: bigint | number | string, currency?: string, includeCurrency = false): string {
  const big = BigInt(cents || 0n);
  const isNeg = big < 0n;
  const abs = isNeg ? -big : big;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  const formatted = `${isNeg ? '-' : ''}${whole}.${frac}`;
  return currency && includeCurrency ? `${formatted} ${currency.toUpperCase()}` : formatted;
}
