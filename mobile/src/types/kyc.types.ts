import { CurrencyCode } from './money.types';

export type KycStatus = 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
export type KycTier = 'UNVERIFIED' | 'VERIFIED' | 'PREMIUM';
export type KycDocumentType = 'PASSPORT' | 'NATIONAL_ID' | 'DRIVERS_LICENSE';

export interface CurrencyLimitDto {
  currency: CurrencyCode;
  perTransactionLimitCents: string;
  dailyLimitCents: string;
  monthlyLimitCents: string;
  currentDailyUsageCents: string;
  currentMonthlyUsageCents: string;
  remainingDailyCents: string;
  remainingMonthlyCents: string;
  formattedPerTransactionLimit: string;
  formattedDailyLimit: string;
  formattedMonthlyLimit: string;
  formattedRemainingDaily: string;
  formattedRemainingMonthly: string;
}

export interface KycStatusResponseDto {
  status: KycStatus;
  kyc_status?: string;
  kycStatus: KycStatus;
  tier: KycTier;
  documentType: KycDocumentType | null;
  documentRefMasked: string | null;
  limits: Record<CurrencyCode, CurrencyLimitDto>;
}

export interface KycSubmitDto {
  documentType: KycDocumentType;
  documentNumber: string;
}

export interface KycSubmitResponseDto {
  status: KycStatus;
  kyc_status?: string;
  kycStatus: KycStatus;
  tier: KycTier;
  message: string;
  documentType: KycDocumentType;
  updatedAt: string;
}
