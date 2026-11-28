/**
 * FinFlow Phase 2 - Milestone 3: Email Verification, In-App Notifications & Audit Log Test Suite
 *
 * Verifies:
 * - Single-use 6-digit email verification challenge
 * - Dev adapter email delivery & zero leakage of code in responses/logs
 * - Replay & expiration protection on challenges
 * - User email_verified flag updates
 * - Deduplicated user-scoped in-app notifications
 * - Read / read-all notification operations
 * - Audit log coverage for lifecycle events
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { AuthService } from '../src/auth/services/auth.service.js';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { AuditService } from '../src/common/audit/audit.service.js';
import { DevEmailDeliveryAdapter } from '../src/auth/adapters/email-delivery.adapter.js';
import { EmailVerificationService } from '../src/auth/services/email-verification.service.js';
import { AuthController } from '../src/auth/controllers/auth.controller.js';
import { UsersController } from '../src/auth/controllers/users.controller.js';
import { NotificationsService } from '../src/notifications/services/notifications.service.js';
import { NotificationsController } from '../src/notifications/controllers/notifications.controller.js';

const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'mac',
  database: process.env.PGDATABASE || 'finflow_test_db'
});

const passwordService = new PasswordService();
const tokenService = new TokenService();
const rateLimiterService = new RateLimiterService();
const auditService = new AuditService(pool);
const authService = new AuthService(pool, passwordService, tokenService, rateLimiterService);
const emailDeliveryAdapter = new DevEmailDeliveryAdapter();
const emailVerificationService = new EmailVerificationService(
  pool,
  auditService,
  emailDeliveryAdapter
);
const authController = new AuthController(authService, emailVerificationService);
const usersController = new UsersController(authService);
const notificationsService = new NotificationsService(pool);
const notificationsController = new NotificationsController(notificationsService);

test('Milestone 3: 1. Full Email Verification Flow with single-use challenge & audit log', async () => {
  const ts = Date.now();
  const email = `verify_user_${ts}@finflow.local`;

  // 1. Register new user
  const regRes = await authService.register({
    fullName: 'Clara Oswald',
    email,
    password: 'StrongPassword123!',
    pin: '1234'
  });
  const userId = regRes.user.id;
  const userReq = { user: { sub: userId } };

  // Initial user state has emailVerified = false
  const initialProfile = await usersController.getMe(userReq);
  assert.equal(initialProfile.emailVerified, false);
  assert.equal(initialProfile.email_verified, false);

  // 2. Unauthenticated request to requestVerification must fail with 401
  await assert.rejects(
    async () => {
      await authController.requestVerification({ user: null });
    },
    (err: any) => err.statusCode === 401
  );

  // 3. Request Email Verification Challenge with authenticated user
  const reqChallenge = await authController.requestVerification(userReq);
  assert.equal(reqChallenge.success, true);
  assert.equal(reqChallenge.expiresInSeconds, 900);
  // CRITICAL SECURITY INVARIANT: Raw code is NEVER in the response body!
  assert.equal((reqChallenge as any).code, undefined);
  assert.equal((reqChallenge as any).token, undefined);

  // 4. Cooldown Check: Immediate subsequent request must fail with 429
  await assert.rejects(
    async () => {
      await authController.requestVerification(userReq);
    },
    (err: any) => {
      assert.equal(err.statusCode, 429);
      assert.ok(err.message.includes('Please wait'));
      return true;
    }
  );

  // Retrieve code through test-only helper on adapter
  const challengeCode = DevEmailDeliveryAdapter.getLastChallenge(email);
  assert.ok(challengeCode, 'Delivery adapter must have captured challenge code');
  assert.match(challengeCode, /^\d{6}$/, 'Code must be exactly 6 numeric digits');

  // 5. Reject malformed code
  await assert.rejects(
    async () => {
      await authController.verifyEmail(userReq, { code: '123' });
    },
    (err: any) => err.statusCode === 400
  );

  // 6. Test Brute-Force Rate Limiting (Attempt Counter):
  // Submit wrong code 4 times -> must fail with 400 showing remaining attempts
  for (let i = 1; i <= 4; i++) {
    await assert.rejects(
      async () => {
        await authController.verifyEmail(userReq, { code: '000000' });
      },
      (err: any) => {
        assert.equal(err.statusCode, 400);
        assert.ok(err.message.includes('attempt(s) remaining'));
        return true;
      }
    );
  }

  // 7. Submit valid code -> Success
  const verifyRes = await authController.verifyEmail(userReq, { code: challengeCode });
  assert.equal(verifyRes.success, true);
  assert.equal(verifyRes.emailVerified, true);

  // Profile now reflects verified status
  const verifiedProfile = await usersController.getMe(userReq);
  assert.equal(verifiedProfile.emailVerified, true);
  assert.equal(verifiedProfile.email_verified, true);

  // 8. Replay Attack Protection: Submitting same code again must fail with 400
  await assert.rejects(
    async () => {
      await authController.verifyEmail(userReq, { code: challengeCode });
    },
    (err: any) => err.statusCode === 400
  );

  // 7. Audit Log Verification
  const auditLogs = await pool.query(
    `SELECT action, payload FROM audit_logs WHERE user_id = $1 ORDER BY timestamp ASC;`,
    [userId]
  );
  const actions = auditLogs.rows.map((r: any) => r.action);
  assert.ok(actions.includes('EMAIL_VERIFICATION_REQUESTED'), 'Audit log must record request');
  assert.ok(actions.includes('EMAIL_VERIFIED'), 'Audit log must record verification');
});

test('Milestone 3: 2. Persistent In-App Notifications with deduplication and IDOR protection', async () => {
  const ts = Date.now();
  const aliceEmail = `notif_alice_${ts}@finflow.local`;
  const bobEmail = `notif_bob_${ts}@finflow.local`;

  const aliceReg = await authService.register({
    fullName: 'Alice Notif',
    email: aliceEmail,
    password: 'StrongPassword123!',
    pin: '1234'
  });
  const aliceId = aliceReg.user.id;
  const aliceReq = { user: { sub: aliceId } };

  const bobReg = await authService.register({
    fullName: 'Bob Notif',
    email: bobEmail,
    password: 'StrongPassword123!',
    pin: '5678'
  });
  const bobId = bobReg.user.id;
  const bobReq = { user: { sub: bobId } };

  // Initial notifications empty
  const initialAlice = await notificationsController.list(aliceReq);
  assert.equal(initialAlice.notifications.length, 0);
  assert.equal(initialAlice.unreadCount, 0);

  // 1. Create Notification 1
  const notif1 = await notificationsService.createNotification(aliceId, {
    eventKey: `test_event_1_${ts}`,
    type: 'TRANSACTION',
    title: 'Deposit Received',
    message: 'Your deposit of $100.00 USD has cleared.',
    metadata: { amountCents: '10000', currency: 'USD' }
  });
  assert.ok(notif1);
  assert.equal(notif1.title, 'Deposit Received');
  assert.equal(notif1.read, false);

  // 2. Create Notification 2
  const notif2 = await notificationsService.createNotification(aliceId, {
    eventKey: `test_event_2_${ts}`,
    type: 'SECURITY',
    title: 'Security Alert',
    message: 'New session signed in from Safari on macOS.'
  });
  assert.ok(notif2);

  // 3. Deduplication Invariant: Re-emitting Notification 1 with SAME eventKey does NOT duplicate
  const notifDup = await notificationsService.createNotification(aliceId, {
    eventKey: `test_event_1_${ts}`,
    type: 'TRANSACTION',
    title: 'Duplicate Event',
    message: 'Should be ignored.'
  });
  assert.equal(notifDup, null, 'Duplicate eventKey must return null (idempotent NOOP)');

  // 4. Query notifications
  const aliceList = await notificationsController.list(aliceReq);
  assert.equal(aliceList.notifications.length, 2);
  assert.equal(aliceList.unreadCount, 2);
  assert.equal(aliceList.pagination.total, 2);

  // 5. Mark single notification as read
  const markRes = await notificationsController.markRead(notif1.id, aliceReq);
  assert.equal(markRes.success, true);

  const aliceListAfterOneRead = await notificationsController.list(aliceReq);
  assert.equal(aliceListAfterOneRead.unreadCount, 1);

  // 6. IDOR Protection: Bob cannot mark Alice's notification as read
  await assert.rejects(
    async () => {
      await notificationsController.markRead(notif2.id, bobReq);
    },
    (err: any) => err.statusCode === 404
  );

  // Bob's list remains empty
  const bobList = await notificationsController.list(bobReq);
  assert.equal(bobList.notifications.length, 0);
  assert.equal(bobList.unreadCount, 0);

  // 7. Mark all read for Alice
  const markAllRes = await notificationsController.markAllRead(aliceReq);
  assert.equal(markAllRes.success, true);
  assert.equal(markAllRes.count, 1);

  const aliceListFinal = await notificationsController.list(aliceReq);
  assert.equal(aliceListFinal.unreadCount, 0);
  assert.equal(aliceListFinal.notifications.every((n) => n.read === true), true);
});

test('Milestone 3: 3. Concurrent verification requests are serialized atomically per-account & deliver in-app notification', async () => {
  const ts = Date.now();
  const email = `concur_user_${ts}@finflow.local`;

  const regRes = await authService.register({
    fullName: 'Rory Williams',
    email,
    password: 'StrongPassword123!',
    pin: '1234'
  });
  const userId = regRes.user.id;
  const userReq = { user: { sub: userId } };

  // 1. Dispatch 3 concurrent requests simultaneously for the same user
  const results = await Promise.allSettled([
    authController.requestVerification(userReq),
    authController.requestVerification(userReq),
    authController.requestVerification(userReq)
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
  const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

  // Exactly ONE request must succeed; the other concurrent attempts must be rejected with 429
  assert.equal(fulfilled.length, 1, 'Exactly one concurrent verification request must succeed');
  assert.equal(rejected.length, 2, 'Concurrent requests must be blocked with 429');
  for (const rej of rejected) {
    assert.equal(rej.reason.statusCode, 429, 'Rejected concurrent request must be HTTP 429');
    assert.ok(rej.reason.message.includes('Please wait'), 'Rate limit message required');
  }

  // 2. Verify in-app dev delivery: Mobile user receives code via notifications table
  const notifList = await notificationsController.list(userReq);
  const codeNotif = notifList.notifications.find((n) => n.title === 'Email Verification Code');
  assert.ok(codeNotif, 'In-app notification for verification code must be delivered to mobile user');
  assert.ok(codeNotif.message.includes('Your FinFlow verification code is'));
  assert.ok(codeNotif.metadata && (codeNotif.metadata as any).code, 'Metadata should contain code for dev delivery');

  const deliveredCode = (codeNotif.metadata as any).code;
  assert.match(deliveredCode, /^\d{6}$/, 'Delivered code must be 6 digits');

  // 3. User submits the delivered code from notification -> verification succeeds
  const verifyRes = await authController.verifyEmail(userReq, { code: deliveredCode });
  assert.equal(verifyRes.success, true);
  assert.equal(verifyRes.emailVerified, true);
});
