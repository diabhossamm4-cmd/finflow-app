import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

export interface JwtPayload {
  sub: string;       // User ID
  email: string;     // User email
  sessionId: string; // Session ID
  kycStatus: string; // Current KYC status
  iat?: number;
  exp?: number;
}

export class TokenService {
  private readonly jwtSecret: string;
  private readonly jwtExpiresIn: string = '60m'; // Short-lived 60 minutes
  private readonly refreshExpiresDays: number = 7; // Refresh token 7 days

  constructor(secret?: string) {
    this.jwtSecret = secret || process.env.JWT_SECRET || 'finflow_production_jwt_secret_key_change_in_env_2026';
  }

  /**
   * Generates a signed, short-lived JWT access token with unique JTI.
   */
  generateAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
    return jwt.sign({ ...payload, jti: crypto.randomUUID() }, this.jwtSecret, {
      expiresIn: this.jwtExpiresIn,
      algorithm: 'HS256'
    });
  }

  /**
   * Verifies and decodes a JWT access token.
   */
  verifyAccessToken(token: string): JwtPayload {
    try {
      return jwt.verify(token, this.jwtSecret, { algorithms: ['HS256'] }) as JwtPayload;
    } catch (err: any) {
      if (err.name === 'TokenExpiredError') {
        throw new Error('TOKEN_EXPIRED: Access token has expired');
      }
      throw new Error(`INVALID_TOKEN: ${err.message}`);
    }
  }

  /**
   * Generates a cryptographically secure random refresh token.
   * Returns the raw token for client delivery and the SHA-256 hash for database storage.
   */
  generateRefreshToken(): { rawToken: string; tokenHash: string; expiresAt: Date } {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + this.refreshExpiresDays * 24 * 60 * 60 * 1000);

    return { rawToken, tokenHash, expiresAt };
  }

  /**
   * Computes SHA-256 hash of a raw token for safe database storage and lookup.
   */
  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  getExpiresInSeconds(): number {
    return 900; // 15 minutes in seconds
  }
}
