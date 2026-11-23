/**
 * Financial money and currency types
 */
export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'EGP';

export interface MoneyAmount {
  minorUnits: bigint;
  currency: CurrencyCode;
  formatted: string;
}
