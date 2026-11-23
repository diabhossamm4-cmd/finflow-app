import { apiClient } from './client';
import { normalizeApiError } from '../../utils/error-mapping';
import {
  BeneficiaryDto,
  CreateBeneficiaryDto,
  UpdateBeneficiaryDto,
  BeneficiaryListResponse,
  BeneficiaryDetailResponse,
  BeneficiaryDeleteResponse
} from '../../types/beneficiary.types';

/**
 * Production Beneficiary API Client
 * Interacts with /api/beneficiaries endpoints and unwraps verified backend response envelopes.
 */
export const BeneficiaryApi = {
  /**
   * Retrieves all active beneficiaries for the authenticated user.
   */
  async list(): Promise<BeneficiaryDto[]> {
    try {
      const response = await apiClient.get<BeneficiaryListResponse>('/api/beneficiaries');
      return response.data?.beneficiaries || [];
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Retrieves a single beneficiary by ID.
   */
  async getById(id: string): Promise<BeneficiaryDto> {
    try {
      const response = await apiClient.get<BeneficiaryDetailResponse>(`/api/beneficiaries/${id}`);
      return response.data.beneficiary;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Registers a new recipient (Bank account or Internal peer).
   */
  async create(dto: CreateBeneficiaryDto): Promise<BeneficiaryDto> {
    try {
      const response = await apiClient.post<BeneficiaryDetailResponse>('/api/beneficiaries', dto);
      return response.data.beneficiary;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Updates mutable fields (name, bankName, country) of an existing beneficiary.
   */
  async update(id: string, dto: UpdateBeneficiaryDto): Promise<BeneficiaryDto> {
    try {
      const response = await apiClient.patch<BeneficiaryDetailResponse>(`/api/beneficiaries/${id}`, dto);
      return response.data.beneficiary;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Soft-deletes (deactivates) a beneficiary.
   */
  async delete(id: string): Promise<BeneficiaryDeleteResponse> {
    try {
      const response = await apiClient.delete<BeneficiaryDeleteResponse>(`/api/beneficiaries/${id}`);
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }
};
