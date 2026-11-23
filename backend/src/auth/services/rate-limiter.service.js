/**
 * Enterprise In-Memory Rate Limiter Service (ESM executable)
 * Implements sliding-window throttling for sensitive auth endpoints.
 */
export class RateLimiterService {
  constructor() {
    this.attempts = new Map();
  }

  /**
   * Checks whether an action is allowed under the rate limit.
   */
  check(key, maxAttempts = 5, windowMs = 60000) {
    const now = Date.now();
    const timestamps = (this.attempts.get(key) || []).filter(ts => now - ts < windowMs);

    if (timestamps.length >= maxAttempts) {
      const oldest = timestamps[0];
      const retryAfterSeconds = Math.ceil((oldest + windowMs - now) / 1000);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, retryAfterSeconds)
      };
    }

    return {
      allowed: true,
      remaining: maxAttempts - timestamps.length,
      retryAfterSeconds: 0
    };
  }

  /**
   * Records an attempt for the specified key.
   */
  record(key, windowMs = 60000) {
    const now = Date.now();
    const timestamps = (this.attempts.get(key) || []).filter(ts => now - ts < windowMs);
    timestamps.push(now);
    this.attempts.set(key, timestamps);
  }

  /**
   * Resets rate limit for a key upon successful authentication.
   */
  reset(key) {
    this.attempts.delete(key);
  }

  /**
   * Cleans expired entries.
   */
  cleanup(windowMs = 60000) {
    const now = Date.now();
    for (const [key, timestamps] of this.attempts.entries()) {
      const valid = timestamps.filter(ts => now - ts < windowMs);
      if (valid.length === 0) {
        this.attempts.delete(key);
      } else {
        this.attempts.set(key, valid);
      }
    }
  }
}
