/**
 * Deterministic FX Fixed-Precision Calculator (ESM executable)
 * Strictly eliminates binary floating-point arithmetic (no parseFloat, no Number math for money).
 * Operates exclusively on BigInt with fixed 6-decimal scaling (10^6).
 */
export class DeterministicFxCalculator {
  static RATE_SCALE = 1000000n; // 10^6 (6 decimal places for Decimal(18,6))
  static FEE_BASIS_POINTS = 50n; // 0.5% platform fee (50 bps / 10,000)
  static MINIMUM_FEE_CENTS = 50n; // Minimum 50 minor units fee

  /**
   * Parses an exact decimal rate string into integer micro-units (scale 10^6) without parseFloat().
   */
  static parseRateToMicros(rateInput) {
    const str = String(rateInput).trim();
    if (!/^\d+(\.\d+)?$/.test(str)) {
      throw new Error(`Invalid exchange rate representation: '${str}'`);
    }

    const [integerPart, fractionalPart = ''] = str.split('.');
    const paddedFraction = fractionalPart.padEnd(6, '0').slice(0, 6);
    return BigInt(integerPart) * this.RATE_SCALE + BigInt(paddedFraction);
  }

  /**
   * Formats integer micro-units (scale 10^6) back to exact Decimal(18,6) string representation.
   */
  static formatMicrosToRate(micros) {
    const isNeg = micros < 0n;
    const abs = isNeg ? -micros : micros;
    const major = abs / this.RATE_SCALE;
    const minor = abs % this.RATE_SCALE;
    return `${isNeg ? '-' : ''}${major}.${minor.toString().padStart(6, '0')}`;
  }

  /**
   * Calculates the platform fee in source currency minor units.
   */
  static calculateFeeCents(sourceAmountCents) {
    const amountBig = BigInt(sourceAmountCents);
    if (amountBig <= 0n) {
      throw new Error('Source amount must be greater than zero');
    }
    // Half-up rounding: (amount * 50 + 5000) / 10000
    const rawFee = (amountBig * this.FEE_BASIS_POINTS + 5000n) / 10000n;
    return rawFee < this.MINIMUM_FEE_CENTS ? this.MINIMUM_FEE_CENTS : rawFee;
  }

  /**
   * Calculates target currency minor units from net source minor units and 6-decimal micro rate.
   */
  static calculateTargetCents(netSourceCents, rateMicros) {
    const netBig = BigInt(netSourceCents);
    const rateBig = BigInt(rateMicros);
    if (netBig <= 0n) {
      throw new Error('Net source amount must be greater than zero');
    }
    const numerator = netBig * rateBig + (this.RATE_SCALE / 2n);
    return numerator / this.RATE_SCALE;
  }

  /**
   * Computes a full deterministic conversion quote.
   */
  static computeQuote(sourceAmountCents, rateStr) {
    const amountBig = BigInt(sourceAmountCents);
    if (amountBig <= 0n) {
      throw new Error('Source amount must be greater than zero');
    }

    const rateMicros = this.parseRateToMicros(rateStr);
    const feeCents = this.calculateFeeCents(amountBig);
    const netSourceCents = amountBig - feeCents;

    if (netSourceCents <= 0n) {
      throw new Error('Amount too small to cover exchange fee');
    }

    const targetAmountCents = this.calculateTargetCents(netSourceCents, rateMicros);
    const formattedRate = this.formatMicrosToRate(rateMicros);

    return {
      rate: formattedRate,
      rateMicros,
      sourceAmountCents: amountBig,
      feeCents,
      netSourceCents,
      targetAmountCents
    };
  }
}
