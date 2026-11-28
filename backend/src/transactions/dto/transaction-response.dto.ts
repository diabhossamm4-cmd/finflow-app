import { formatMinorUnits } from '../../wallet/dto/wallet-response.dto.js';

export interface TransactionMetadata {
  [key: string]: any;
}

export interface TransactionResponseDto {
  id: string;
  type: 'DEPOSIT' | 'EXCHANGE' | 'TRANSFER';
  direction: 'INCOMING' | 'OUTGOING';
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
  // Backward compatibility / alias fields:
  amount_cents?: string;
  fee_cents?: string;
  created_at?: string;
}

export interface PaginatedTransactionsDto {
  transactions: TransactionResponseDto[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

export function formatTransactionRow(row: any): TransactionResponseDto {
  const amountCents = String(row.amount_cents || '0');
  const feeCents = String(row.fee_cents || '0');
  const createdAtIso =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : new Date(row.created_at).toISOString();

  return {
    id: String(row.id),
    type: row.type,
    direction: row.direction,
    currency: String(row.currency).toUpperCase(),
    amountCents,
    formatted: formatMinorUnits(amountCents),
    feeCents,
    formattedFee: formatMinorUnits(feeCents),
    status: String(row.status).toUpperCase(),
    description: String(row.description || ''),
    reference: row.reference ? String(row.reference) : null,
    createdAt: createdAtIso,
    metadata: row.metadata || {},
    amount_cents: amountCents,
    fee_cents: feeCents,
    created_at: createdAtIso
  };
}
