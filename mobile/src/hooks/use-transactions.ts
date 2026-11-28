import { useQuery } from '@tanstack/react-query';
import { TransactionsApi } from '../services/api/transactions.api';
import { ListTransactionsParams, PaginatedTransactionsResponse, TransactionItem } from '../types/transaction.types';

export const TRANSACTIONS_QUERY_KEY = 'transactions';

export function useTransactionsQuery(params?: ListTransactionsParams) {
  return useQuery<PaginatedTransactionsResponse>({
    queryKey: [TRANSACTIONS_QUERY_KEY, params],
    queryFn: () => TransactionsApi.listTransactions(params),
    staleTime: 10_000,
    gcTime: 5 * 60_000
  });
}

export function useTransactionDetailQuery(id: string) {
  return useQuery<TransactionItem>({
    queryKey: [TRANSACTIONS_QUERY_KEY, 'detail', id],
    queryFn: () => TransactionsApi.getTransactionById(id),
    enabled: Boolean(id),
    staleTime: 30_000
  });
}
