import crypto from 'node:crypto';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';
import { RateLimiterService } from './rate-limiter.service.js';
import { RegisterDto } from '../dto/register.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { RefreshTokenDto } from '../dto/refresh-token.dto.js';
import { AuthResponseDto, RefreshResponseDto, SafeUser } from '../dto/auth-response.dto.js';
import { AuditService } from '../../common/audit/audit.service.js';
import { NotificationsService } from '../../notifications/services/notifications.service.js';

export interface RequestMetadata {
  ipAddress?: string;
  userAgent?: string;
}

export class AuthService {
  constructor(
    private readonly pool: any,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly rateLimiter: RateLimiterService,
    private readonly auditService: AuditService = new AuditService(pool),
    private readonly notificationsService: NotificationsService = new NotificationsService(pool)
  ) {}

  /**
   * Registers a new user with Argon2id-hashed credentials and sets up multi-currency wallets.
   */
  async register(dto: RegisterDto, meta: RequestMetadata = {}): Promise<{ user: SafeUser }> {
    const validation = RegisterDto.validate(dto);
    if (!validation.valid) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const normalizedEmail = dto.email.trim().toLowerCase();

    // Check duplicate email
    const existing = await this.pool.query('SELECT id FROM users WHERE email = $1;', [normalizedEmail]);
    if (existing.rows.length > 0) {
      const err: any = new Error('CONFLICT: User with this email already exists');
      err.statusCode = 409;
      throw err;
    }

    // Hash Password and PIN using Argon2id
    const passwordHash = await this.passwordService.hashPassword(dto.password);
    const pinHash = await this.passwordService.hashPin(dto.pin);
    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const pinSalt = crypto.randomBytes(16).toString('hex');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      const userId = crypto.randomUUID();
      const walletId = crypto.randomUUID();
      const resolvedFullName = (dto.fullName || (dto as any).full_name || '').trim();

      // Insert User
      const userRes = await client.query(`
        INSERT INTO users (id, full_name, email, password_hash, password_salt, pin_hash, pin_salt, kyc_status, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'NOT_STARTED', NOW(), NOW())
        RETURNING id, full_name, email, kyc_status, created_at, updated_at;
      `, [userId, resolvedFullName, normalizedEmail, passwordHash, passwordSalt, pinHash, pinSalt]);

      const user = userRes.rows[0];

      // Insert Wallet
      await client.query(`
        INSERT INTO wallets (id, user_id, status, created_at, updated_at)
        VALUES ($1, $2, 'ACTIVE', NOW(), NOW());
      `, [walletId, userId]);

      // Initialize Wallet Balances & Customer Ledger Accounts for supported currencies
      const currencies = ['USD', 'EUR', 'EGP', 'GBP'];
      for (const curr of currencies) {
        await client.query(`
          INSERT INTO wallet_balances (id, wallet_id, currency, amount_cents, version, updated_at)
          VALUES (gen_random_uuid(), $1, $2, 0, 0, NOW());
        `, [walletId, curr]);

        const customerAccountCode = `LIABILITY:USER:${userId}:${curr}`;
        await client.query(`
          INSERT INTO ledger_accounts (id, code, name, type, currency, wallet_id, allow_negative, created_at)
          VALUES (gen_random_uuid(), $1, $2, 'LIABILITY', $3, $4, false, NOW())
          ON CONFLICT (code) DO NOTHING;
        `, [customerAccountCode, `Customer ${curr} Wallet`, curr, walletId]);
      }

      await this.auditService.log({ userId, action: 'USER_REGISTERED' }, client);
      await client.query('COMMIT;');

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          kycStatus: user.kyc_status,
          emailVerified: false,
          email_verified: false,
          createdAt: user.created_at,
          updatedAt: user.updated_at
        }
      };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Authenticates user via Argon2id, generates rotating refresh token & short-lived JWT.
   */
  async login(dto: LoginDto, meta: RequestMetadata = {}): Promise<AuthResponseDto> {
    const validation = LoginDto.validate(dto);
    if (!validation.valid) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const rateLimitKey = `login:${meta.ipAddress || '127.0.0.1'}:${normalizedEmail}`;

    // Rate Limiting Check
    const rateCheck = this.rateLimiter.check(rateLimitKey, 5, 60000);
    if (!rateCheck.allowed) {
      const err: any = new Error(`TOO_MANY_REQUESTS: Too many login attempts. Please retry after ${rateCheck.retryAfterSeconds} seconds`);
      err.statusCode = 429;
      throw err;
    }

    const userRes = await this.pool.query(`
      SELECT id, full_name, email, password_hash, kyc_status, email_verified
      FROM users
      WHERE email = $1;
    `, [normalizedEmail]);

    if (userRes.rows.length === 0) {
      this.rateLimiter.record(rateLimitKey);
      await this.passwordService.dummyVerify(dto.password);
      const err: any = new Error('UNAUTHORIZED: Invalid email or password');
      err.statusCode = 401;
      throw err;
    }

    const user = userRes.rows[0];
    const passwordValid = await this.passwordService.verifyPassword(user.password_hash, dto.password);

    if (!passwordValid) {
      this.rateLimiter.record(rateLimitKey);
      const err: any = new Error('UNAUTHORIZED: Invalid email or password');
      err.statusCode = 401;
      throw err;
    }

    // Reset rate limiter upon successful credentials
    this.rateLimiter.reset(rateLimitKey);

    // Create Session and Rotating Refresh Token
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      const sessionId = crypto.randomUUID();
      const { rawToken, tokenHash, expiresAt: refreshExpiresAt } = this.tokenService.generateRefreshToken();

      const accessToken = this.tokenService.generateAccessToken({
        sub: user.id,
        email: user.email,
        sessionId,
        kycStatus: user.kyc_status
      });

      const accessTokenHash = this.tokenService.hashToken(accessToken);
      const sessionExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      await client.query(`
        INSERT INTO sessions (id, user_id, token_hash, refresh_token, expires_at, revoked, ip_address, user_agent, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, false, $6, $7, NOW(), NOW());
      `, [sessionId, user.id, accessTokenHash, tokenHash, sessionExpiresAt, meta.ipAddress || null, meta.userAgent || null]);

      await client.query(`
        INSERT INTO refresh_tokens (id, session_id, token_hash, is_used, expires_at, created_at)
        VALUES (gen_random_uuid(), $1, $2, false, $3, NOW());
      `, [sessionId, tokenHash, refreshExpiresAt]);

      await this.auditService.log({ userId: user.id, action: 'USER_LOGGED_IN' }, client);
      await client.query('COMMIT;');

      return {
        accessToken,
        refreshToken: rawToken,
        tokenType: 'Bearer',
        expiresIn: this.tokenService.getExpiresInSeconds(),
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          kycStatus: user.kyc_status,
          emailVerified: Boolean(user.email_verified),
          email_verified: Boolean(user.email_verified),
          createdAt: user.created_at
        }
      };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Refreshes access token with Refresh Token Rotation and Automatic Reuse Detection.
   */
  async refresh(dto: RefreshTokenDto, meta: RequestMetadata = {}): Promise<RefreshResponseDto> {
    const validation = RefreshTokenDto.validate(dto);
    if (!validation.valid) {
      const err: any = new Error(`VALIDATION_ERROR: ${validation.errors.join('; ')}`);
      err.statusCode = 400;
      throw err;
    }

    const tokenHash = this.tokenService.hashToken(dto.refreshToken.trim());
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN;');

      // Row-level lock on refresh token and session
      const tokenRes = await client.query(`
        SELECT rt.id, rt.session_id, rt.token_hash, rt.is_used, rt.expires_at,
               s.user_id, s.revoked, s.expires_at as session_expires_at,
               u.email, u.full_name, u.kyc_status
        FROM refresh_tokens rt
        JOIN sessions s ON rt.session_id = s.id
        JOIN users u ON s.user_id = u.id
        WHERE rt.token_hash = $1
        FOR UPDATE OF rt, s;
      `, [tokenHash]);

      if (tokenRes.rows.length === 0) {
        await client.query('COMMIT;');
        const err: any = new Error('UNAUTHORIZED: Invalid refresh token');
        err.statusCode = 401;
        throw err;
      }

      const record = tokenRes.rows[0];
      const now = new Date();

      // 1. Session status check: If already revoked or expired, block immediately!
      if (record.revoked || new Date(record.session_expires_at) < now) {
        await client.query('COMMIT;');
        const err: any = new Error('UNAUTHORIZED: Session is revoked or expired');
        err.statusCode = 401;
        throw err;
      }

      // 2. REUSE DETECTION: If an already-used refresh token is presented, revoke the entire session!
      if (record.is_used) {
        await client.query(`
          UPDATE sessions
          SET revoked = true, revoked_at = NOW(), updated_at = NOW()
          WHERE id = $1;
        `, [record.session_id]);

        await client.query(`
          UPDATE refresh_tokens
          SET is_used = true
          WHERE session_id = $1;
        `, [record.session_id]);

        await this.auditService.log({ userId: record.user_id, action: 'SESSION_REVOKED_TOKEN_REUSE' }, client);
        await this.notificationsService.createNotification(record.user_id, {
          eventKey: `session_revoked_${record.session_id}`,
          type: 'SECURITY',
          title: 'Session Revoked',
          message: 'A session was revoked after unusual sign-in activity.'
        }, client);
        await client.query('COMMIT;');

        const err: any = new Error('UNAUTHORIZED: Refresh token reuse detected. Session has been revoked for security.');
        err.statusCode = 401;
        throw err;
      }

      // 3. Expiration check
      if (new Date(record.expires_at) < now) {
        await client.query('COMMIT;');
        const err: any = new Error('UNAUTHORIZED: Refresh token has expired');
        err.statusCode = 401;
        throw err;
      }

      // 4. Invalidate currently presented token
      await client.query(`
        UPDATE refresh_tokens
        SET is_used = true
        WHERE id = $1;
      `, [record.id]);

      // 5. Generate new rotating refresh token
      const { rawToken: newRawToken, tokenHash: newTokenHash, expiresAt: newExpiresAt } = this.tokenService.generateRefreshToken();

      await client.query(`
        INSERT INTO refresh_tokens (id, session_id, token_hash, is_used, expires_at, created_at)
        VALUES (gen_random_uuid(), $1, $2, false, $3, NOW());
      `, [record.session_id, newTokenHash, newExpiresAt]);

      // 6. Generate new short-lived JWT access token
      const newAccessToken = this.tokenService.generateAccessToken({
        sub: record.user_id,
        email: record.email,
        sessionId: record.session_id,
        kycStatus: record.kyc_status
      });

      const newAccessTokenHash = this.tokenService.hashToken(newAccessToken);
      await client.query(`
        UPDATE sessions
        SET token_hash = $1, refresh_token = $2, ip_address = COALESCE($3, ip_address), user_agent = COALESCE($4, user_agent), updated_at = NOW()
        WHERE id = $5;
      `, [newAccessTokenHash, newTokenHash, meta.ipAddress || null, meta.userAgent || null, record.session_id]);

      await client.query('COMMIT;');

      return {
        accessToken: newAccessToken,
        refreshToken: newRawToken,
        tokenType: 'Bearer',
        expiresIn: this.tokenService.getExpiresInSeconds()
      };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Logs out user and revokes active session.
   */
  async logout(sessionId?: string, refreshToken?: string): Promise<{ success: boolean; message: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      let targetSessionId = sessionId;

      if (!targetSessionId && refreshToken) {
        const tokenHash = this.tokenService.hashToken(refreshToken.trim());
        const findSession = await client.query('SELECT session_id FROM refresh_tokens WHERE token_hash = $1;', [tokenHash]);
        if (findSession.rows.length > 0) {
          targetSessionId = findSession.rows[0].session_id;
        }
      }

      if (targetSessionId) {
        await client.query(`
          UPDATE sessions
          SET revoked = true, revoked_at = NOW(), updated_at = NOW()
          WHERE id = $1;
        `, [targetSessionId]);

        await client.query(`
          UPDATE refresh_tokens
          SET is_used = true
          WHERE session_id = $1;
        `, [targetSessionId]);
      }

      await client.query('COMMIT;');
      return { success: true, message: 'Logged out successfully' };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Retrieves safe profile of authenticated user.
   */
  async getMe(userId: string): Promise<SafeUser> {
    const res = await this.pool.query(`
      SELECT id, full_name, email, kyc_status, email_verified, created_at, updated_at
      FROM users
      WHERE id = $1;
    `, [userId]);

    if (res.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: User not found');
      err.statusCode = 404;
      throw err;
    }

    const row = res.rows[0];
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      kycStatus: row.kyc_status,
      emailVerified: Boolean(row.email_verified),
      email_verified: Boolean(row.email_verified),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  /**
   * Helper to find a user by email (used for unauthenticated email verification requests).
   */
  async findUserByEmail(email: string): Promise<{ id: string; email: string; emailVerified: boolean } | null> {
    const res = await this.pool.query(
      `SELECT id, email, email_verified FROM users WHERE email = $1;`,
      [email.trim().toLowerCase()]
    );
    if (res.rows.length === 0) return null;
    return {
      id: res.rows[0].id,
      email: res.rows[0].email,
      emailVerified: Boolean(res.rows[0].email_verified)
    };
  }

  /**
   * Validates if a session is currently active and not revoked.
   */
  async validateSession(sessionId: string, userId: string): Promise<boolean> {
    const res = await this.pool.query(`
      SELECT revoked, expires_at
      FROM sessions
      WHERE id = $1 AND user_id = $2;
    `, [sessionId, userId]);

    if (res.rows.length === 0) return false;
    const s = res.rows[0];
    if (s.revoked) return false;
    if (new Date(s.expires_at) < new Date()) return false;
    return true;
  }
}
