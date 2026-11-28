export type TransactionType = 'DEPOSIT' | 'EXCHANGE' | 'TRANSFER';
export type TransactionDirection = 'INCOMING' | 'OUTGOING';

export interface TransactionMetadata {
  counterpartyName?: string;
  counterpartyType?: string;
  counterpartyIdentifier?: string;
  counterpartyEmail?: string;
  fromCurrency?: string;
  toCurrency?: string;
  sourceAmountCents?: string;
  targetAmountCents?: string;
  targetCurrency?: string;
  exchangeRate?: string;
  feeCents?: string;
  depositRef?: string;
  transactionRef?: string;
  [key: string]: any;
}

export interface TransactionItem {
  id: string;
  type: TransactionType;
  direction: TransactionDirection;
  currency: string;
  amountCents: string;
  formatted: string;
  feeCents: string;
  formattedFee: string;
  status: string;
  description: string;
  reference: string | null;
  createdAt: string;
  metadata?: TransactionMetadata;
}

export interface TransactionPagination {
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface PaginatedTransactionsResponse {
  transactions: TransactionItem[];
  pagination: TransactionPagination;
}

export interface ListTransactionsParams {
  type?: string;
  direction?: string;
  currency?: string;
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}
