import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

/**
 * Token Service (ESM executable)
 * Manages JWT access tokens and cryptographically secure hashed refresh tokens.
 */
export class TokenService {
  constructor(secret) {
    this.jwtSecret = secret || process.env.JWT_SECRET || 'finflow_production_jwt_secret_key_change_in_env_2026';
    this.jwtExpiresIn = '15m'; // Short-lived 15 minutes
    this.refreshExpiresDays = 7; // Refresh token 7 days
  }

  /**
   * Generates a signed, short-lived JWT access token with unique JTI.
   */
  generateAccessToken(payload) {
    return jwt.sign({ ...payload, jti: crypto.randomUUID() }, this.jwtSecret, {
      expiresIn: this.jwtExpiresIn,
      algorithm: 'HS256'
    });
  }

  /**
   * Verifies and decodes a JWT access token.
   */
  verifyAccessToken(token) {
    try {
      return jwt.verify(token, this.jwtSecret, { algorithms: ['HS256'] });
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new Error('TOKEN_EXPIRED: Access token has expired');
      }
      throw new Error(`INVALID_TOKEN: ${err.message}`);
    }
  }

  /**
   * Generates a cryptographically secure random refresh token.
   */
  generateRefreshToken() {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + this.refreshExpiresDays * 24 * 60 * 60 * 1000);

    return { rawToken, tokenHash, expiresAt };
  }

  /**
   * Computes SHA-256 hash of a raw token for safe database storage and lookup.
   */
  hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  getExpiresInSeconds() {
    return 900; // 15 minutes in seconds
  }
}
