/**
 * Exchange Response DTOs
 */

export interface ExchangeQuoteResponseDto {
  quoteId: string;
  fromCurrency: string;
  toCurrency: string;
  sourceAmountCents: string;
  rate: string;
  feeCents: string;
  netSourceCents: string;
  targetAmountCents: string;
  expiresAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'USED';

  // Phase 1 backward compatibility aliases
  quote_id?: string;
  from_currency?: string;
  to_currency?: string;
  source_amount_cents?: number;
  fee_cents?: number;
  target_amount_cents?: number;
  expires_at?: number | string;
}

export interface ExecuteExchangeResponseDto {
  success: boolean;
  exchangeId: string;
  quoteId: string;
  fromCurrency: string;
  toCurrency: string;
  debitedCents: string;
  creditedCents: string;
  feeCents: string;
  rate: string;
  status: 'COMPLETED';
  timestamp: string;
  balances?: Array<{ currency: string; amountCents: string }>;
  isCached?: boolean;

  // Phase 1 backward compatibility aliases
  exchange_id?: string;
  from_currency?: string;
  to_currency?: string;
  debited_cents?: number;
  credited_cents?: number;
  fee_cents?: number;
}
