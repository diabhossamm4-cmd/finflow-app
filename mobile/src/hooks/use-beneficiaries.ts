import { useQuery, useMutation } from '@tanstack/react-query';
import { BeneficiaryApi } from '../services/api/beneficiary.api';
import { QUERY_KEYS, queryInvalidators } from '../config/query-client';
import { CreateBeneficiaryDto, UpdateBeneficiaryDto } from '../types/beneficiary.types';

/**
 * Hook to retrieve user beneficiaries.
 */
export function useBeneficiariesQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.beneficiaries,
    queryFn: () => BeneficiaryApi.list(),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false
  });
}

/**
 * Hook to retrieve a single beneficiary by ID.
 */
export function useBeneficiaryDetailQuery(id: string | null) {
  return useQuery({
    queryKey: [...QUERY_KEYS.beneficiaries, id],
    queryFn: () => (id ? BeneficiaryApi.getById(id) : Promise.reject(new Error('ID required'))),
    enabled: !!id,
    staleTime: 30 * 1000
  });
}

/**
 * Hook to register a new beneficiary.
 * Invalidates beneficiaries query cache on backend confirmation.
 */
export function useCreateBeneficiaryMutation() {
  return useMutation({
    mutationFn: (dto: CreateBeneficiaryDto) => BeneficiaryApi.create(dto),
    onSuccess: () => {
      queryInvalidators.invalidateBeneficiaries();
    }
  });
}

/**
 * Hook to update an existing beneficiary.
 * Invalidates beneficiaries query cache on backend confirmation.
 */
export function useUpdateBeneficiaryMutation() {
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateBeneficiaryDto }) =>
      BeneficiaryApi.update(id, dto),
    onSuccess: () => {
      queryInvalidators.invalidateBeneficiaries();
    }
  });
}

/**
 * Hook to soft-delete (deactivate) a beneficiary.
 * Strictly avoids optimistic deletion: awaits backend confirmation before invalidating cache.
 */
export function useDeleteBeneficiaryMutation() {
  return useMutation({
    mutationFn: (id: string) => BeneficiaryApi.delete(id),
    onSuccess: () => {
      queryInvalidators.invalidateBeneficiaries();
    }
  });
}
