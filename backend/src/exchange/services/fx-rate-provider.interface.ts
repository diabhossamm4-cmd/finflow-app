/**
 * Exchange Rate Provider Interface
 * Decouples ExchangeService from external rate sources (Mock, Bloomberg, Fixer, etc.)
 */
export interface FxRateProvider {
  getRates(): Promise<Record<string, string>>;
  getRate(fromCurrency: string, toCurrency: string): Promise<string>;
}
