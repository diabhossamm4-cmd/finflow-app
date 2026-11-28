import { QueryClient } from '@tanstack/react-query';

/**
 * Enterprise QueryClient configuration for FinFlow Mobile.
 * Enforces financial safety:
 * 1. Read queries retry safely with exponential backoff.
 * 2. Mutations NEVER retry automatically on ambiguous failure!
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,       // 30 seconds
      gcTime: 5 * 60 * 1000,      // 5 minutes
      retry: (failureCount, error: any) => {
        // Do not retry 4xx client errors (400, 401, 403, 404, 422)
        if (error?.statusCode >= 400 && error?.statusCode < 500) {
          return false;
        }
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true
    },
    mutations: {
      // CRITICAL FINANCIAL INVARIANT:
      // Never automatically retry state-mutating requests (transfer, exchange, deposit)
      // after an ambiguous network failure to prevent duplicate execution risks.
      retry: false,
      // CRITICAL NETWORK RESILIENCE INVARIANT:
      // Never silently pause financial mutations in an indeterminate state when offline.
      // FinancialRecoveryStorage handles offline pre-flight and throws deterministic NetworkOfflineError.
      networkMode: 'always'
    }
  }
});

// Cache query keys for consistent invalidation
export const QUERY_KEYS = {
  wallet: ['wallet'] as const,
  exchangeRates: ['exchange', 'rates'] as const,
  beneficiaries: ['beneficiaries'] as const,
  transfers: ['transfers'] as const,
  transactions: ['transactions'] as const,
  notifications: ['notifications'] as const,
  kycStatus: ['kyc', 'status'] as const,
  userProfile: ['user', 'profile'] as const
};

// Invalidation helper functions
export const queryInvalidators = {
  invalidateWallet: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.wallet }),
  invalidateTransfers: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.transfers }),
  invalidateTransactions: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.transactions }),
  invalidateNotifications: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications }),
  invalidateBeneficiaries: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.beneficiaries }),
  invalidateKyc: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.kycStatus }),
  invalidateAllFinancials: () => {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.wallet }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.transfers }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.transactions }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.kycStatus })
    ]);
  }
};
