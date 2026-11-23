import { useQuery, useMutation } from '@tanstack/react-query';
import { KycApi } from '../services/api/kyc.api';
import { KycSubmitDto } from '../types/kyc.types';
import { QUERY_KEYS, queryInvalidators } from '../config/query-client';
import { useAuthStore } from '../stores/auth-store';

/**
 * Hook to retrieve real-time KYC status, verification tier, and multi-currency limits.
 * Server state is authoritative.
 */
export function useKycStatusQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.kycStatus,
    queryFn: () => KycApi.getStatus(),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000
  });
}

/**
 * Mutation hook for government document verification submission.
 *
 * CRITICAL ARCHITECTURAL CONSTRAINTS:
 * 1. retry: false (never auto-retry mutation).
 * 2. Does NOT send an Idempotency-Key header (backend is intentionally non-idempotent compliance update).
 * 3. On success, invalidates kycStatus query cache and synchronizes user.kycStatus in useAuthStore.
 */
export function useSubmitKycMutation() {
  return useMutation({
    mutationFn: (payload: KycSubmitDto) => KycApi.submitKyc(payload),
    retry: false,
    onSuccess: (data) => {
      // 1. Invalidate TanStack Query server cache
      queryInvalidators.invalidateKyc();

      // 2. Synchronize user profile in auth-store session (green verified badge)
      useAuthStore.setState((state) => ({
        user: state.user
          ? {
              ...state.user,
              kycStatus: (data.kycStatus || data.status) as any
            }
          : null
      }));
    }
  });
}
