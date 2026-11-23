import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { TransferApi } from '../services/api/transfer.api';
import { QUERY_KEYS, queryInvalidators } from '../config/query-client';
import { CreateTransferRequestDto } from '../types/transfer.types';

const PAGE_SIZE = 20;

/**
 * Hook for paginated transfer history using infinite scroll.
 */
export function useTransfersInfiniteQuery() {
  return useInfiniteQuery({
    queryKey: [...QUERY_KEYS.transfers, 'infinite'],
    queryFn: ({ pageParam = 0 }) =>
      TransferApi.listTransfers({ limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage?.transfers || lastPage.transfers.length < PAGE_SIZE) {
        return undefined; // No more pages
      }
      return allPages.length * PAGE_SIZE;
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false
  });
}

/**
 * Hook for single transfer lookup.
 */
export function useTransferDetailQuery(id: string | null) {
  return useQuery({
    queryKey: [...QUERY_KEYS.transfers, id],
    queryFn: () => (id ? TransferApi.getTransferById(id) : Promise.reject(new Error('ID required'))),
    enabled: !!id,
    staleTime: 60 * 1000
  });
}

/**
 * Hook for executing atomic money transfer with 4-digit PIN.
 *
 * CRITICAL FINANCIAL INVARIANTS:
 * 1. retry: false (Never automatically retry state-mutating requests after network drop).
 * 2. On success, concurrently invalidates:
 *    - ['wallet'] (balances debited)
 *    - ['transfers'] (transfer record inserted)
 *    - ['kyc', 'status'] (outbound daily quota consumed)
 */
export function useExecuteTransferMutation() {
  return useMutation({
    mutationFn: ({
      dto,
      idempotencyKey
    }: {
      dto: CreateTransferRequestDto;
      idempotencyKey: string;
    }) => TransferApi.executeGuardedTransfer(dto, idempotencyKey),
    retry: false,
    networkMode: 'always',
    onSuccess: () => {
      queryInvalidators.invalidateAllFinancials();
    }
  });
}
