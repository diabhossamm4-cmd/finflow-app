export interface CreateLedgerAccountDto {
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE' | 'CLEARING';
  currency: 'USD' | 'EUR' | 'EGP' | 'GBP';
  walletId?: string;
  allowNegative?: boolean;
}

export interface LedgerAccountDto {
  id: string;
  code: string;
  name: string;
  type: string;
  currency: string;
  currentBalanceCents: string;
  allowNegative: boolean;
  createdAt: string;
}
