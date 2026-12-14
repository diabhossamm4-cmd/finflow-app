/**
 * Enterprise Financial Money Engine
 * Guarantees ZERO JavaScript floating-point inaccuracies (IEEE-754).
 * All monetary amounts are handled strictly as integer minor units (BigInt).
 */

const AMOUNT_REGEX = /^-?\d+([.,]\d{1,2})?$/;

/**
 * Parses a user input amount string (e.g. "100.50", "25", "0.05") into integer minor units (cents).
 * Zero floating-point operations.
 */
export function parseMinorUnits(input: string, decimals = 2): bigint {
  if (!input || typeof input !== 'string') {
    throw new Error('INVALID_AMOUNT: Input must be a non-empty string');
  }

  const clean = input.trim();
  if (!AMOUNT_REGEX.test(clean)) {
    throw new Error(`INVALID_AMOUNT: "${input}" is not a valid currency amount format`);
  }

  const isNegative = clean.startsWith('-');
  const unsigned = isNegative ? clean.slice(1) : clean;

  const [majorPart, minorPart = ''] = unsigned.replace(',', '.').split('.');

  const majorBig = BigInt(majorPart || '0');
  const multiplier = 10n ** BigInt(decimals);

  // Normalize minor part to exact number of decimal places (e.g. "5" -> "50")
  const paddedMinor = minorPart.padEnd(decimals, '0').slice(0, decimals);
  const minorBig = BigInt(paddedMinor || '0');

  const total = majorBig * multiplier + minorBig;
  return isNegative ? -total : total;
}

/**
 * Formats integer minor units to a human-readable decimal string (e.g. 10050n -> "100.50 USD").
 * Zero floating-point arithmetic.
 */
export function formatMinorUnits(
  minorUnits: bigint | string | number,
  currency?: string
): string {
  const big = typeof minorUnits === 'bigint' ? minorUnits : BigInt(String(minorUnits).trim());
  const isNegative = big < 0n;
  const abs = isNegative ? -big : big;

  const major = abs / 100n;
  const minor = abs % 100n;

  const sign = isNegative ? '-' : '';
  const formatted = `${sign}${major.toLocaleString('en-US')}.${minor.toString().padStart(2, '0')}`;

  return currency ? `${formatted} ${currency.toUpperCase()}` : formatted;
}

/**
 * Computes percentage fee in basis points using strict integer arithmetic.
 * e.g. 50 basis points = 0.5% (50 / 10,000)
 */
export function calculateBasisPointsFee(
  amountCents: bigint,
  basisPoints: bigint,
  minimumFeeCents = 0n
): bigint {
  if (amountCents < 0n || basisPoints < 0n) {
    throw new Error('INVALID_INPUT: Amount and basis points must be non-negative');
  }

  // Integer division with floor: (amount * bps) / 10,000
  const fee = (amountCents * basisPoints) / 10_000n;
  return fee > minimumFeeCents ? fee : minimumFeeCents;
}

/** Transfer fee of 0.5%, rounded half-up, with a 50 minor-unit minimum. */
export function calculateTransferFee(amountCents: bigint): bigint {
  const roundedFee = (amountCents * 50n + 5000n) / 10000n;
  return roundedFee > 50n ? roundedFee : 50n;
}

/**
 * Addition of minor units.
 */
export function addMoney(a: bigint, b: bigint): bigint {
  return a + b;
}

/**
 * Subtraction of minor units.
 */
export function subtractMoney(a: bigint, b: bigint): bigint {
  return a - b;
}

/**
 * Comparison of minor units.
 * Returns -1 if a < b, 0 if a === b, 1 if a > b.
 */
export function compareMoney(a: bigint, b: bigint): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
