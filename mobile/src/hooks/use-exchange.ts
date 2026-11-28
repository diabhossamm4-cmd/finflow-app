import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ExchangeApi } from '../services/api/exchange.api';
import { QUERY_KEYS, queryInvalidators } from '../config/query-client';
import { ExchangeQuoteRequestDto, ExecuteExchangeRequestDto } from '../types/exchange.types';

/**
 * Custom React Hook for fetching real-time cross rates.
 */
export function useExchangeRatesQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.exchangeRates,
    queryFn: () => ExchangeApi.getRates(),
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false
  });
}

/**
 * Custom React Hook for generating authoritative FX quotes.
 * Server state: 60-second TTL.
 */
export function useExchangeQuoteMutation() {
  return useMutation({
    mutationFn: (dto: ExchangeQuoteRequestDto) => ExchangeApi.createQuote(dto)
  });
}

/**
 * Custom React Hook for executing currency conversions.
 * CRITICAL FINANCIAL INVARIANT: retry: false (Never retry mutations automatically!)
 */
export function useExecuteExchangeMutation() {
  return useMutation({
    mutationFn: ({ dto, idempotencyKey }: { dto: ExecuteExchangeRequestDto; idempotencyKey: string }) =>
      ExchangeApi.executeGuardedExchange(dto, idempotencyKey),
    retry: false,
    networkMode: 'always',
    onSuccess: () => {
      // Invalidate all financial queries (wallet, transfers, transactions, notifications)
      queryInvalidators.invalidateAllFinancials();
    }
  });
}
