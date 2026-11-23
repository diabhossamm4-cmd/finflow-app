/**
 * Wallet Response Helper Functions (ESM executable)
 */
export function formatMinorUnits(amountCents, currency) {
  const big = BigInt(amountCents);
  const isNeg = big < 0n;
  const abs = isNeg ? -big : big;
  const major = abs / 100n;
  const minor = abs % 100n;
  const paddedMinor = minor.toString().padStart(2, '0');
  const sign = isNeg ? '-' : '';
  return `${sign}${major}.${paddedMinor}`;
}
