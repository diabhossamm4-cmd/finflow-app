export interface LedgerPostingDto {
  accountCode: string;
  direction: 'DEBIT' | 'CREDIT';
  amountCents: string | bigint; // Accepts string representation or BigInt
  currency: 'USD' | 'EUR' | 'EGP' | 'GBP';
}

export interface CreateJournalEntryDto {
  transactionRef: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'EXCHANGE' | 'TRANSFER' | 'FEE';
  description: string;
  postings: LedgerPostingDto[];
  metadata?: Record<string, any>;
}

export interface JournalEntryResultDto {
  id: string;
  transactionRef: string;
  type: string;
  description: string;
  timestamp: string;
  postingsCount: number;
  currencies: string[];
}
