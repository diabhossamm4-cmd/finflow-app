import { CurrencyCode } from './money.types';

export type BeneficiaryType = 'BANK' | 'INTERNAL';
export type BeneficiaryStatus = 'ACTIVE' | 'INACTIVE';

/**
 * Beneficiary entity contract matching backend BeneficiaryResponseDto
 */
export interface BeneficiaryDto {
  id: string;
  userId: string;
  user_id?: string;
  name: string;
  type: BeneficiaryType;
  accountIdentifier: string;
  account_identifier?: string;
  country: string;
  currency: CurrencyCode;
  bankName: string | null;
  bank_name?: string | null;
  status: BeneficiaryStatus;
  createdAt: string;
  created_at?: string;
  updatedAt: string;
  updated_at?: string;
}

/**
 * Payload for POST /api/beneficiaries
 */
export interface CreateBeneficiaryDto {
  name: string;
  type?: BeneficiaryType;
  accountIdentifier: string;
  currency: CurrencyCode;
  bankName?: string;
  country?: string;
}

/**
 * Payload for PATCH /api/beneficiaries/:id (mutable fields only)
 */
export interface UpdateBeneficiaryDto {
  name?: string;
  bankName?: string | null;
  country?: string;
  status?: BeneficiaryStatus;
}

/**
 * Runtime envelopes matching verified backend responses
 */
export interface BeneficiaryListResponse {
  beneficiaries: BeneficiaryDto[];
}

export interface BeneficiaryDetailResponse {
  beneficiary: BeneficiaryDto;
}

export interface BeneficiaryDeleteResponse {
  success: boolean;
}
