import { Injectable, Inject } from '@nestjs/common';
import crypto from 'node:crypto';
import { PG_POOL } from '../../database/database.module.js';
import { EmailDeliveryAdapter, DevEmailDeliveryAdapter } from '../adapters/email-delivery.adapter.js';
import { AuditService } from '../../common/audit/audit.service.js';

@Injectable()
export class EmailVerificationService {
  constructor(
    @Inject(PG_POOL) private readonly pool: any,
    private readonly auditService: AuditService,
    private readonly emailAdapter: EmailDeliveryAdapter = new DevEmailDeliveryAdapter()
  ) {}

  /**
   * Requests a single-use 6-digit email verification challenge.
   * Atomically locks the user record to serialize concurrent requests,
   * enforces 60s cooldown and 5/15m window limits, and creates in-app notification
   * for local/simulated account delivery.
   */
  async requestVerification(userId: string): Promise<{ success: boolean; message: string; expiresInSeconds: number }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      // 1. Serialize requests per user account via row lock
      const userRes = await client.query(
        `SELECT id, email, email_verified FROM users WHERE id = $1 FOR UPDATE;`,
        [userId]
      );

      if (userRes.rows.length === 0) {
        const err: any = new Error('NOT_FOUND: User not found');
        err.statusCode = 404;
        throw err;
      }

      const user = userRes.rows[0];
      if (user.email_verified) {
        await client.query('ROLLBACK;');
        return {
          success: true,
          message: 'Email is already verified',
          expiresInSeconds: 0
        };
      }

      // 2. Cooldown Check: Enforce minimum 60 seconds between resend requests (within the locked transaction)
      const recentRes = await client.query(
        `SELECT created_at FROM email_verification_challenges
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1;`,
        [userId]
      );
      if (recentRes.rows.length > 0) {
        const lastCreated = new Date(recentRes.rows[0].created_at).getTime();
        const now = Date.now();
        const elapsedMs = now - lastCreated;
        if (elapsedMs < 60 * 1000) {
          const remainingSec = Math.ceil((60 * 1000 - elapsedMs) / 1000);
          const err: any = new Error(`TOO_MANY_REQUESTS: Please wait ${remainingSec}s before requesting a new verification code.`);
          err.statusCode = 429;
          throw err;
        }
      }

      // 3. Sliding Window Rate Limit: Max 5 verification requests per 15 minutes
      const windowRes = await client.query(
        `SELECT COUNT(*)::int as count FROM email_verification_challenges
         WHERE user_id = $1 AND created_at > NOW() - INTERVAL '15 minutes';`,
        [userId]
      );
      if (windowRes.rows[0]?.count >= 5) {
        const err: any = new Error('TOO_MANY_REQUESTS: Maximum verification code requests reached for this window. Please wait 15 minutes.');
        err.statusCode = 429;
        throw err;
      }

      // 4. Invalidate any existing unconsumed challenges for this user
      await client.query(
        `UPDATE email_verification_challenges
         SET used = true
         WHERE user_id = $1 AND used = false;`,
        [userId]
      );

      // 5. Generate cryptographic 6-digit numeric code
      const rawCode = crypto.randomInt(100000, 999999).toString();
      const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
      const expiresInSeconds = 900; // 15 minutes TTL

      const challengeRes = await client.query(
        `INSERT INTO email_verification_challenges (id, user_id, token_hash, attempts, expires_at, used, created_at)
         VALUES (gen_random_uuid(), $1, $2, 0, NOW() + INTERVAL '15 minutes', false, NOW())
         RETURNING id;`,
        [userId, tokenHash]
      );
      const challengeId = challengeRes.rows[0].id;

      // 6. Local delivery for simulated/dev accounts: In-App notification
      await client.query(
        `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
         VALUES (
           gen_random_uuid(),
           $1,
           $2,
           'SECURITY',
           'Email Verification Code',
           $3,
           $4,
           false,
           NOW()
         )
         ON CONFLICT (user_id, event_key) DO NOTHING;`,
        [
          userId,
          `email_code_${challengeId}`,
          `Your FinFlow verification code is ${rawCode}. Valid for 15 minutes.`,
          JSON.stringify({ challengeId, code: rawCode, channel: 'simulated_delivery' })
        ]
      );

      // 7. Audit log (inside transaction)
      await this.auditService.log(
        {
          userId,
          action: 'EMAIL_VERIFICATION_REQUESTED',
          payload: { email: user.email, challengeId }
        },
        client
      );

      await client.query('COMMIT;');

      // 8. Dispatch via delivery adapter
      await this.emailAdapter.sendVerificationEmail(user.email, rawCode);

      return {
        success: true,
        message: 'Verification challenge dispatched',
        expiresInSeconds
      };
    } catch (err) {
      try { await client.query('ROLLBACK;'); } catch {}
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Verifies the email challenge code with brute-force protection (max 5 attempts).
   */
  async verifyEmail(userId: string, code: string): Promise<{ success: boolean; emailVerified: boolean }> {
    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      const err: any = new Error('VALIDATION_ERROR: Verification code must be exactly 6 numeric digits');
      err.statusCode = 400;
      throw err;
    }

    const cleanCode = code.trim();
    const submittedHash = crypto.createHash('sha256').update(cleanCode).digest('hex');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      // Lock the active unconsumed challenge row for this user
      const challengeRes = await client.query(
        `SELECT id, user_id, token_hash, attempts, expires_at, used
         FROM email_verification_challenges
         WHERE user_id = $1 AND used = false
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE;`,
        [userId]
      );

      if (challengeRes.rows.length === 0) {
        const err: any = new Error('BAD_REQUEST: No active verification challenge found. Please request a new code.');
        err.statusCode = 400;
        throw err;
      }

      const challenge = challengeRes.rows[0];

      // Check expiration
      if (new Date(challenge.expires_at) < new Date()) {
        await client.query(
          `UPDATE email_verification_challenges SET used = true WHERE id = $1;`,
          [challenge.id]
        );
        await client.query('COMMIT;');
        const err: any = new Error('BAD_REQUEST: Verification code has expired. Please request a new one.');
        err.statusCode = 400;
        throw err;
      }

      // Check if attempts already exhausted
      if (challenge.attempts >= 5) {
        await client.query(
          `UPDATE email_verification_challenges SET used = true WHERE id = $1;`,
          [challenge.id]
        );
        await client.query('COMMIT;');
        const err: any = new Error('TOO_MANY_ATTEMPTS: Maximum verification attempts exceeded. Code has been invalidated. Please request a new code.');
        err.statusCode = 429;
        throw err;
      }

      // Check if code matches
      if (submittedHash !== challenge.token_hash) {
        const newAttempts = challenge.attempts + 1;
        const remaining = 5 - newAttempts;

        if (remaining <= 0) {
          await client.query(
            `UPDATE email_verification_challenges SET attempts = $1, used = true WHERE id = $2;`,
            [newAttempts, challenge.id]
          );
          await client.query('COMMIT;');
          const err: any = new Error('TOO_MANY_ATTEMPTS: Invalid verification code. Maximum attempts reached. Code has been invalidated.');
          err.statusCode = 429;
          throw err;
        } else {
          await client.query(
            `UPDATE email_verification_challenges SET attempts = $1 WHERE id = $2;`,
            [newAttempts, challenge.id]
          );
          await client.query('COMMIT;');
          const err: any = new Error(`BAD_REQUEST: Invalid verification code. ${remaining} attempt(s) remaining.`);
          err.statusCode = 400;
          throw err;
        }
      }

      // Code matched! Mark challenge used
      await client.query(
        `UPDATE email_verification_challenges SET used = true WHERE id = $1;`,
        [challenge.id]
      );

      // Mark user email verified
      await client.query(
        `UPDATE users SET email_verified = true, updated_at = NOW() WHERE id = $1;`,
        [userId]
      );

      // Audit log
      await this.auditService.log(
        {
          userId,
          action: 'EMAIL_VERIFIED',
          payload: { challengeId: challenge.id }
        },
        client
      );

      // In-app Notification
      await client.query(
        `INSERT INTO notifications (id, user_id, event_key, type, title, message, read, created_at)
         VALUES (
           gen_random_uuid(),
           $1,
           $2,
           'SECURITY',
           'Email Verified',
           'Your email address has been verified successfully. Account limits are active.',
           false,
           NOW()
         )
         ON CONFLICT (user_id, event_key) DO NOTHING;`,
        [userId, `email_verified_${userId}`]
      );

      await client.query('COMMIT;');

      return {
        success: true,
        emailVerified: true
      };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }
}
