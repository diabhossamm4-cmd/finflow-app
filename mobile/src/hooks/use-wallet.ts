import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { WalletApi } from '../services/api/wallet.api';
import { QUERY_KEYS, queryInvalidators } from '../config/query-client';
import { DepositDto, DepositResponseDto } from '../types/wallet.types';

/**
 * Custom React Hook for fetching the authenticated user's wallet.
 * Uses TanStack Query as the single source of truth for server state.
 * Never derives balances from local state or client-side calculation.
 */
export function useWalletQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.wallet,
    queryFn: () => WalletApi.getWallet(),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true
  });
}

/**
 * Custom React Hook for depositing money into the user's wallet.
 * Enforces server-side financial mutation integrity and query invalidation.
 * Critical Invariant: Mutations do NOT retry automatically on failure!
 */
export function useDepositMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ dto, idempotencyKey }: { dto: DepositDto; idempotencyKey: string }) =>
      WalletApi.executeGuardedDeposit(dto, idempotencyKey),
    retry: false,
    networkMode: 'always',
    onSuccess: () => {
      // Strictly invalidate server state rather than calculating balances locally
      queryInvalidators.invalidateAllFinancials();
    }
  });
}
