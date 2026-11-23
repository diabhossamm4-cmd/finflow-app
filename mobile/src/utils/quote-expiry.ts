/**
 * Quote Expiry Calculator
 * Computes remaining time and status strictly derived from server-provided ISO-8601 timestamps.
 * Zero reliance on arbitrary local timers or client clock manufacturing.
 */

export interface QuoteExpiryStatus {
  secondsRemaining: number;
  isExpired: boolean;
  isExpiringSoon: boolean; // 10 seconds or less
  formattedCountdown: string;
}

export function computeQuoteExpiry(expiresAtIso: string, nowMs = Date.now()): QuoteExpiryStatus {
  if (!expiresAtIso || typeof expiresAtIso !== 'string') {
    return {
      secondsRemaining: 0,
      isExpired: true,
      isExpiringSoon: false,
      formattedCountdown: '00:00'
    };
  }

  const expiryMs = new Date(expiresAtIso).getTime();
  if (isNaN(expiryMs)) {
    return {
      secondsRemaining: 0,
      isExpired: true,
      isExpiringSoon: false,
      formattedCountdown: '00:00'
    };
  }

  const diffMs = Math.max(0, expiryMs - nowMs);
  const secondsRemaining = Math.ceil(diffMs / 1000);
  const isExpired = diffMs <= 0;
  const isExpiringSoon = !isExpired && secondsRemaining <= 10;

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const formattedCountdown = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  return {
    secondsRemaining,
    isExpired,
    isExpiringSoon,
    formattedCountdown
  };
}
