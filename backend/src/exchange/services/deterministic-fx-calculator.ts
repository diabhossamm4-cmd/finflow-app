/**
 * Deterministic FX Fixed-Precision Calculator
 * Strictly eliminates binary floating-point arithmetic (no parseFloat, no Number math for money).
 * Operates exclusively on BigInt with fixed 6-decimal scaling (10^6).
 */
export class DeterministicFxCalculator {
  public static readonly RATE_SCALE: bigint = 1000000n; // 10^6 (6 decimal places for Decimal(18,6))
  public static readonly FEE_BASIS_POINTS: bigint = 50n; // 0.5% platform fee (50 bps / 10,000)
  public static readonly MINIMUM_FEE_CENTS: bigint = 50n; // Minimum 50 minor units fee

  /**
   * Parses an exact decimal rate string (e.g. "0.92", "1.087", "49.50") into integer micro-units (scale 10^6)
   * without using parseFloat() or any binary floating-point representation.
   */
  static parseRateToMicros(rateInput: string | number | bigint): bigint {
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
  static formatMicrosToRate(micros: bigint): string {
    const isNeg = micros < 0n;
    const abs = isNeg ? -micros : micros;
    const major = abs / this.RATE_SCALE;
    const minor = abs % this.RATE_SCALE;
    return `${isNeg ? '-' : ''}${major}.${minor.toString().padStart(6, '0')}`;
  }

  /**
   * Calculates the platform fee in source currency minor units.
   * Rule: 0.5% (50 basis points) with half-up rounding, minimum 50 minor units.
   */
  static calculateFeeCents(sourceAmountCents: bigint): bigint {
    if (sourceAmountCents <= 0n) {
      throw new Error('Source amount must be greater than zero');
    }
    // Half-up rounding: (amount * 50 + 5000) / 10000
    const rawFee = (sourceAmountCents * this.FEE_BASIS_POINTS + 5000n) / 10000n;
    return rawFee < this.MINIMUM_FEE_CENTS ? this.MINIMUM_FEE_CENTS : rawFee;
  }

  /**
   * Calculates target currency minor units from net source minor units and 6-decimal micro rate.
   * Formula: targetAmount = round_half_up(netSourceCents * rateMicros / 10^6).
   */
  static calculateTargetCents(netSourceCents: bigint, rateMicros: bigint): bigint {
    if (netSourceCents <= 0n) {
      throw new Error('Net source amount must be greater than zero');
    }
    const numerator = netSourceCents * rateMicros + (this.RATE_SCALE / 2n);
    return numerator / this.RATE_SCALE;
  }

  /**
   * Computes a full deterministic conversion quote.
   */
  static computeQuote(sourceAmountCents: bigint, rateStr: string) {
    if (sourceAmountCents <= 0n) {
      throw new Error('Source amount must be greater than zero');
    }

    const rateMicros = this.parseRateToMicros(rateStr);
    const feeCents = this.calculateFeeCents(sourceAmountCents);
    const netSourceCents = sourceAmountCents - feeCents;

    if (netSourceCents <= 0n) {
      throw new Error('Amount too small to cover exchange fee');
    }

    const targetAmountCents = this.calculateTargetCents(netSourceCents, rateMicros);
    const formattedRate = this.formatMicrosToRate(rateMicros);

    return {
      rate: formattedRate,
      rateMicros,
      sourceAmountCents,
      feeCents,
      netSourceCents,
      targetAmountCents
    };
  }
}
