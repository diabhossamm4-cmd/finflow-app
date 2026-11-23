export enum KycStatus {
  NOT_STARTED = 'NOT_STARTED',
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED'
}

export enum KycTier {
  UNVERIFIED = 'UNVERIFIED',
  VERIFIED = 'VERIFIED',
  PREMIUM = 'PREMIUM'
}

export enum KycDocumentType {
  PASSPORT = 'PASSPORT',
  NATIONAL_ID = 'NATIONAL_ID',
  DRIVERS_LICENSE = 'DRIVERS_LICENSE'
}

export const ALLOWED_DOCUMENT_TYPES = [
  KycDocumentType.PASSPORT,
  KycDocumentType.NATIONAL_ID,
  KycDocumentType.DRIVERS_LICENSE
] as const;

export interface CurrencyLimitConfig {
  perTransactionLimitCents: bigint;
  dailyLimitCents: bigint;
  monthlyLimitCents: bigint;
}

/**
 * Enterprise KYC Tier Limits Configuration
 * All monetary amounts are integer minor units (BigInt).
 * Floating-point representation is strictly prohibited.
 */
export const KYC_TIER_LIMITS: Record<KycTier, Record<string, CurrencyLimitConfig>> = {
  [KycTier.UNVERIFIED]: {
    USD: {
      perTransactionLimitCents: 50_000n,    // $500.00
      dailyLimitCents: 100_000n,            // $1,000.00
      monthlyLimitCents: 500_000n           // $5,000.00
    },
    EUR: {
      perTransactionLimitCents: 50_000n,    // €500.00
      dailyLimitCents: 100_000n,            // €1,000.00
      monthlyLimitCents: 500_000n           // €5,000.00
    },
    GBP: {
      perTransactionLimitCents: 50_000n,    // £500.00
      dailyLimitCents: 100_000n,            // £1,000.00
      monthlyLimitCents: 500_000n           // £5,000.00
    },
    EGP: {
      perTransactionLimitCents: 2_500_000n, // 25,000.00 EGP
      dailyLimitCents: 5_000_000n,          // 50,000.00 EGP
      monthlyLimitCents: 25_000_000n        // 250,000.00 EGP
    }
  },
  [KycTier.VERIFIED]: {
    USD: {
      perTransactionLimitCents: 500_000n,    // $5,000.00
      dailyLimitCents: 1_000_000n,           // $10,000.00
      monthlyLimitCents: 5_000_000n          // $50,000.00
    },
    EUR: {
      perTransactionLimitCents: 500_000n,    // €5,000.00
      dailyLimitCents: 1_000_000n,           // €10,000.00
      monthlyLimitCents: 5_000_000n          // €50,000.00
    },
    GBP: {
      perTransactionLimitCents: 500_000n,    // £5,000.00
      dailyLimitCents: 1_000_000n,           // £10,000.00
      monthlyLimitCents: 5_000_000n          // £50,000.00
    },
    EGP: {
      perTransactionLimitCents: 25_000_000n, // 250,000.00 EGP
      dailyLimitCents: 50_000_000n,          // 500,000.00 EGP
      monthlyLimitCents: 250_000_000n        // 2,500,000.00 EGP
    }
  },
  [KycTier.PREMIUM]: {
    USD: {
      perTransactionLimitCents: 2_500_000n,  // $25,000.00
      dailyLimitCents: 5_000_000n,           // $50,000.00
      monthlyLimitCents: 25_000_000n         // $250,000.00
    },
    EUR: {
      perTransactionLimitCents: 2_500_000n,
      dailyLimitCents: 5_000_000n,
      monthlyLimitCents: 25_000_000n
    },
    GBP: {
      perTransactionLimitCents: 2_500_000n,
      dailyLimitCents: 5_000_000n,
      monthlyLimitCents: 25_000_000n
    },
    EGP: {
      perTransactionLimitCents: 100_000_000n,
      dailyLimitCents: 200_000_000n,
      monthlyLimitCents: 1_000_000_000n
    }
  }
};

/**
 * Resolves server-side KYC tier based on user KYC status.
 * Client-supplied tiers are NEVER trusted.
 */
export function resolveKycTier(kycStatus: string | null | undefined): KycTier {
  if (!kycStatus) return KycTier.UNVERIFIED;
  const normalized = kycStatus.toUpperCase().trim();
  switch (normalized) {
    case KycStatus.VERIFIED:
      return KycTier.VERIFIED;
    case KycTier.PREMIUM:
      return KycTier.PREMIUM;
    case KycStatus.PENDING:
    case KycStatus.REJECTED:
    case KycStatus.NOT_STARTED:
    default:
      return KycTier.UNVERIFIED;
  }
}

/**
 * Deterministically formats minor units (cents) to decimal strings without floating-point loss.
 */
export function formatMinorUnits(cents: bigint | number | string, decimals: number = 2): string {
  const b = typeof cents === 'bigint' ? cents : BigInt(cents);
  const isNegative = b < 0n;
  const abs = isNegative ? -b : b;
  const divisor = 10n ** BigInt(decimals);
  const integerPart = abs / divisor;
  const fractionalPart = abs % divisor;
  const fractionalStr = fractionalPart.toString().padStart(decimals, '0');
  return `${isNegative ? '-' : ''}${integerPart.toString()}.${fractionalStr}`;
}
