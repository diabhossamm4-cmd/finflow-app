/**
 * Mock FX Rate Provider (ESM executable)
 * Serves deterministic cross-currency rates with 6 decimal places (Decimal 18,6).
 */
export class MockFxProvider {
  static RATES = {
    USD_EUR: '0.920000',
    EUR_USD: '1.087000',
    USD_EGP: '49.500000',
    EGP_USD: '0.020200',
    EUR_EGP: '53.800000',
    EGP_EUR: '0.018500',
    GBP_USD: '1.270000',
    USD_GBP: '0.787000',
    GBP_EUR: '1.168000',
    EUR_GBP: '0.856000',
    GBP_EGP: '62.860000',
    EGP_GBP: '0.015900'
  };

  async getRates() {
    return { ...MockFxProvider.RATES };
  }

  async getRate(fromCurrency, toCurrency) {
    const from = fromCurrency.toUpperCase();
    const to = toCurrency.toUpperCase();

    if (from === to) {
      return '1.000000';
    }

    const pair = `${from}_${to}`;
    const rate = MockFxProvider.RATES[pair];

    if (!rate) {
      throw new Error(`Unsupported currency pair: ${pair}`);
    }

    return rate;
  }
}
