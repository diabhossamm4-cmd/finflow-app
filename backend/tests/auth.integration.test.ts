import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import crypto from 'node:crypto';
import { AuthService } from '../src/auth/services/auth.service.js';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { AuthController } from '../src/auth/controllers/auth.controller.js';
import { UsersController } from '../src/auth/controllers/users.controller.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';

// Dedicated FinFlow test database configuration
const DB_CONFIG = {
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || process.env.USER || 'mac',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'finflow_test_db'
};

let pool;
let authService;
let passwordService;
let tokenService;
let rateLimiter;
let authController;
let usersController;
let jwtAuthGuard;

test.before(async () => {
  pool = new pg.Pool(DB_CONFIG);
  passwordService = new PasswordService();
  tokenService = new TokenService('integration_test_secret_key_1234567890');
  rateLimiter = new RateLimiterService();
  authService = new AuthService(pool, passwordService, tokenService, rateLimiter);
  authController = new AuthController(authService);
  usersController = new UsersController(authService);
  jwtAuthGuard = new JwtAuthGuard(tokenService, authService);
});

test.after(async () => {
  if (pool) {
    await pool.end();
  }
});

test('Real PostgreSQL: Register user creates Argon2id credentials and multi-currency wallets', async () => {
  const email = `reg_test_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';
  const rawPin = '1234';

  const regResult = await authController.register({
    email,
    password: rawPassword,
    fullName: 'Jane Doe',
    pin: rawPin
  });

  assert.ok(regResult.user);
  assert.equal(regResult.user.email, email.toLowerCase());
  assert.equal(regResult.user.fullName, 'Jane Doe');
  assert.equal(regResult.user.kycStatus, 'NOT_STARTED');

  // Verify in PostgreSQL: User record
  const userRow = await pool.query('SELECT * FROM users WHERE id = $1;', [regResult.user.id]);
  assert.equal(userRow.rows.length, 1);
  const u = userRow.rows[0];

  // Argon2id verification
  assert.ok(u.password_hash.startsWith('$argon2id$v=19$'), 'Password must use Argon2id');
  assert.ok(u.pin_hash.startsWith('$argon2id$v=19$'), 'PIN must use Argon2id');
  assert.notEqual(u.password_hash, rawPassword);
  assert.notEqual(u.pin_hash, rawPin);

  // Verify Wallet
  const walletRow = await pool.query('SELECT * FROM wallets WHERE user_id = $1;', [regResult.user.id]);
  assert.equal(walletRow.rows.length, 1);
  assert.equal(walletRow.rows[0].status, 'ACTIVE');

  // Verify 4 Currency Balances exist and initialized to 0
  const balances = await pool.query('SELECT currency, amount_cents FROM wallet_balances WHERE wallet_id = $1 ORDER BY currency;', [walletRow.rows[0].id]);
  assert.equal(balances.rows.length, 4);
  const currencies = balances.rows.map(b => b.currency);
  assert.deepEqual(currencies.sort(), ['EGP', 'EUR', 'GBP', 'USD'].sort());
  for (const b of balances.rows) {
    assert.equal(b.amount_cents, '0');
  }

  // Verify Ledger Accounts exist
  const ledgerAccounts = await pool.query('SELECT code, type, allow_negative FROM ledger_accounts WHERE wallet_id = $1;', [walletRow.rows[0].id]);
  assert.equal(ledgerAccounts.rows.length, 4);
  for (const la of ledgerAccounts.rows) {
    assert.equal(la.type, 'LIABILITY');
    assert.equal(la.allow_negative, false);
  }
});

test('Real PostgreSQL: Duplicate email registration is strictly rejected with 409', async () => {
  const email = `dup_test_${Date.now()}@finflow.local`;

  await authController.register({
    email,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Duplicate User',
    pin: '1234'
  });

  await assert.rejects(async () => {
    await authController.register({
      email,
      password: 'StrongP@ssw0rd2026!',
      fullName: 'Duplicate Attempt',
      pin: '5678'
    });
  }, (err) => {
    assert.equal(err.statusCode, 409);
    assert.ok(err.message.includes('CONFLICT'));
    return true;
  });
});

test('Real PostgreSQL: Login success generates session, rotating refresh token, and short-lived JWT', async () => {
  const email = `login_success_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';

  await authController.register({
    email,
    password: rawPassword,
    fullName: 'Login User',
    pin: '1234'
  });

  const loginRes = await authController.login({
    email,
    password: rawPassword
  });

  assert.ok(loginRes.accessToken);
  assert.ok(loginRes.refreshToken);
  assert.equal(loginRes.tokenType, 'Bearer');
  assert.equal(loginRes.expiresIn, 900);
  assert.equal(loginRes.user.email, email.toLowerCase());

  // Verify session in PostgreSQL
  const sessionRes = await pool.query('SELECT * FROM sessions WHERE user_id = $1;', [loginRes.user.id]);
  assert.equal(sessionRes.rows.length, 1);
  const session = sessionRes.rows[0];
  assert.equal(session.revoked, false);

  // Verify hashed refresh token in PostgreSQL
  const tokenHash = tokenService.hashToken(loginRes.refreshToken);
  const rtRes = await pool.query('SELECT * FROM refresh_tokens WHERE session_id = $1;', [session.id]);
  assert.equal(rtRes.rows.length, 1);
  assert.equal(rtRes.rows[0].token_hash, tokenHash);
  assert.equal(rtRes.rows[0].is_used, false);

  // SECURITY CHECK: Raw refresh token MUST NOT exist in PostgreSQL
  const rawCheck = await pool.query('SELECT 1 FROM refresh_tokens WHERE token_hash = $1;', [loginRes.refreshToken]);
  assert.equal(rawCheck.rows.length, 0, 'Raw refresh token must never be stored in database');
});

test('Real PostgreSQL: Login rejects wrong password and non-existent email', async () => {
  const email = `login_fail_${Date.now()}@finflow.local`;

  await authController.register({
    email,
    password: 'StrongP@ssw0rd2026!',
    fullName: 'Fail User',
    pin: '1234'
  });

  // Wrong password
  await assert.rejects(async () => {
    await authController.login({ email, password: 'WrongPassword#999' });
  }, (err) => {
    assert.equal(err.statusCode, 401);
    assert.ok(err.message.includes('Invalid email or password'));
    return true;
  });

  // Non-existent email
  await assert.rejects(async () => {
    await authController.login({ email: 'nonexistent@finflow.local', password: 'AnyPassword#123' });
  }, (err) => {
    assert.equal(err.statusCode, 401);
    assert.ok(err.message.includes('Invalid email or password'));
    return true;
  });
});

test('Real PostgreSQL: Authenticated GET /api/users/me returns safe profile without security leaks', async () => {
  const email = `me_test_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';

  await authController.register({
    email,
    password: rawPassword,
    fullName: 'Profile User',
    pin: '9876'
  });

  const loginRes = await authController.login({ email, password: rawPassword });

  // Simulate authenticated HTTP request through JwtAuthGuard
  const fakeReq = {
    headers: { authorization: `Bearer ${loginRes.accessToken}` }
  };

  const activated = await jwtAuthGuard.canActivate(fakeReq);
  assert.equal(activated, true);
  assert.ok(fakeReq.user);

  const profile = await usersController.getMe(fakeReq);

  assert.equal(profile.email, email.toLowerCase());
  assert.equal(profile.fullName, 'Profile User');
  assert.equal(profile.kycStatus, 'NOT_STARTED');

  // CRITICAL SECURITY CHECKS: Zero password hashes, PIN hashes, or salts in response!
  assert.equal(profile.password_hash, undefined, 'password_hash must not be exposed');
  assert.equal(profile.passwordHash, undefined, 'passwordHash must not be exposed');
  assert.equal(profile.pin_hash, undefined, 'pin_hash must not be exposed');
  assert.equal(profile.pinHash, undefined, 'pinHash must not be exposed');
  assert.equal(profile.password_salt, undefined, 'password_salt must not be exposed');
  assert.equal(profile.pin_salt, undefined, 'pin_salt must not be exposed');
});

test('Real PostgreSQL: Refresh Token Rotation issues new tokens and invalidates old token', async () => {
  const email = `rotate_test_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';

  await authController.register({ email, password: rawPassword, fullName: 'Rotate User', pin: '1234' });
  const loginRes = await authController.login({ email, password: rawPassword });

  const oldRefreshToken = loginRes.refreshToken;
  const oldTokenHash = tokenService.hashToken(oldRefreshToken);

  // Rotate token
  const refreshRes = await authController.refresh({ refreshToken: oldRefreshToken });

  assert.ok(refreshRes.accessToken);
  assert.ok(refreshRes.refreshToken);
  assert.notEqual(refreshRes.accessToken, loginRes.accessToken);
  assert.notEqual(refreshRes.refreshToken, oldRefreshToken);

  // Verify in PostgreSQL: Old token is now marked is_used = true
  const oldDbCheck = await pool.query('SELECT is_used FROM refresh_tokens WHERE token_hash = $1;', [oldTokenHash]);
  assert.equal(oldDbCheck.rows[0].is_used, true, 'Old token must be marked as used');

  // Verify in PostgreSQL: New token exists and is_used = false
  const newTokenHash = tokenService.hashToken(refreshRes.refreshToken);
  const newDbCheck = await pool.query('SELECT is_used FROM refresh_tokens WHERE token_hash = $1;', [newTokenHash]);
  assert.equal(newDbCheck.rows[0].is_used, false, 'New token must be unused');
});

test('Real PostgreSQL: REFRESH TOKEN REUSE DETECTION revokes entire session family', async () => {
  const email = `reuse_test_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';

  await authController.register({ email, password: rawPassword, fullName: 'Reuse Test User', pin: '1234' });
  const loginRes = await authController.login({ email, password: rawPassword });

  const initialRefreshToken = loginRes.refreshToken;

  // Legitimate user rotates token -> Initial token becomes used
  const firstRotation = await authController.refresh({ refreshToken: initialRefreshToken });
  assert.ok(firstRotation.refreshToken);

  // ATTACKER (or replay): Attempts to reuse initialRefreshToken!
  await assert.rejects(async () => {
    await authController.refresh({ refreshToken: initialRefreshToken });
  }, (err) => {
    assert.equal(err.statusCode, 401);
    assert.ok(err.message.includes('Refresh token reuse detected'));
    return true;
  });

  // Verify session in PostgreSQL: MUST BE REVOKED!
  const userCheck = await pool.query('SELECT id FROM users WHERE email = $1;', [email.toLowerCase()]);
  const sessionCheck = await pool.query('SELECT revoked, revoked_at FROM sessions WHERE user_id = $1;', [userCheck.rows[0].id]);
  assert.equal(sessionCheck.rows[0].revoked, true, 'Session must be immediately revoked upon reuse detection');
  assert.ok(sessionCheck.rows[0].revoked_at !== null, 'revoked_at timestamp must be recorded');

  // Verify that even the newly issued legitimate token is now BLOCKED because session is revoked!
  await assert.rejects(async () => {
    await authController.refresh({ refreshToken: firstRotation.refreshToken });
  }, (err) => {
    assert.equal(err.statusCode, 401);
    assert.ok(err.message.includes('Session is revoked or expired'));
    return true;
  });

  const alerts = await pool.query('SELECT type, metadata FROM notifications WHERE user_id = $1;', [userCheck.rows[0].id]);
  assert.deepEqual(alerts.rows, [{ type: 'SECURITY', metadata: null }]);
  const auditEvents = await pool.query('SELECT action FROM audit_logs WHERE user_id = $1 ORDER BY timestamp;', [userCheck.rows[0].id]);
  assert.deepEqual(auditEvents.rows.map(({ action }) => action), [
    'USER_REGISTERED', 'USER_LOGGED_IN', 'SESSION_REVOKED_TOKEN_REUSE'
  ]);
});

test('Real PostgreSQL: Logout revokes session and blocks subsequent requests', async () => {
  const email = `logout_test_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';

  await authController.register({ email, password: rawPassword, fullName: 'Logout User', pin: '1234' });
  const loginRes = await authController.login({ email, password: rawPassword });

  const fakeReq = {
    headers: { authorization: `Bearer ${loginRes.accessToken}` }
  };

  // Before logout: access is allowed
  await jwtAuthGuard.canActivate(fakeReq);

  // Execute Logout
  const logoutRes = await authController.logout(fakeReq, { refreshToken: loginRes.refreshToken });
  assert.equal(logoutRes.success, true);

  // After logout: access token is BLOCKED by JwtAuthGuard
  await assert.rejects(async () => {
    await jwtAuthGuard.canActivate(fakeReq);
  }, (err) => {
    assert.equal(err.statusCode, 401);
    assert.ok(err.message.includes('Session has been revoked'));
    return true;
  });

  // After logout: refresh token is BLOCKED
  await assert.rejects(async () => {
    await authController.refresh({ refreshToken: loginRes.refreshToken });
  }, (err) => {
    assert.equal(err.statusCode, 401);
    return true;
  });
});

test('Real PostgreSQL: Rate limiter blocks consecutive brute-force login attempts', async () => {
  const email = `brute_test_${Date.now()}@finflow.local`;
  const wrongPassword = 'WrongPassword#999';

  // 5 consecutive wrong attempts
  for (let i = 0; i < 5; i++) {
    await assert.rejects(async () => {
      await authController.login({ email, password: wrongPassword });
    }, (err) => err.statusCode === 401);
  }

  // 6th attempt must be throttled with 429 Too Many Requests
  await assert.rejects(async () => {
    await authController.login({ email, password: wrongPassword });
  }, (err) => {
    assert.equal(err.statusCode, 429);
    assert.ok(err.message.includes('TOO_MANY_REQUESTS'));
    return true;
  });
});

test('Real PostgreSQL: Expired Refresh Token is rejected', async () => {
  const email = `expired_rt_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';

  await authController.register({ email, password: rawPassword, fullName: 'Expired User', pin: '1234' });
  const loginRes = await authController.login({ email, password: rawPassword });

  // Manually expire the refresh token in PostgreSQL
  const tokenHash = tokenService.hashToken(loginRes.refreshToken);
  await pool.query("UPDATE refresh_tokens SET expires_at = NOW() - INTERVAL '1 hour' WHERE token_hash = $1;", [tokenHash]);

  await assert.rejects(async () => {
    await authController.refresh({ refreshToken: loginRes.refreshToken });
  }, (err) => {
    assert.equal(err.statusCode, 401);
    assert.ok(err.message.includes('Refresh token has expired'));
    return true;
  });
});

test('Real PostgreSQL: Concurrent Refresh Requests race condition is safely serialized', async () => {
  const email = `concurrent_refresh_${Date.now()}@finflow.local`;
  const rawPassword = 'StrongP@ssw0rd2026!';

  await authController.register({ email, password: rawPassword, fullName: 'Concurrent Refresh User', pin: '1234' });
  const loginRes = await authController.login({ email, password: rawPassword });

  const sharedToken = loginRes.refreshToken;

  // Dispatch 2 concurrent refresh calls with the exact same refresh token
  const [res1, res2] = await Promise.allSettled([
    authController.refresh({ refreshToken: sharedToken }),
    authController.refresh({ refreshToken: sharedToken })
  ]);

  const fulfilled = [res1, res2].filter(r => r.status === 'fulfilled');
  const rejected = [res1, res2].filter(r => r.status === 'rejected');

  // Under PostgreSQL row-level locks (FOR UPDATE OF rt, s), the two requests are serialized:
  // Exactly 1 can succeed first, and the second is safely rejected (reuse or invalidation), OR both safely handled.
  assert.ok(fulfilled.length <= 1, 'At most one concurrent refresh request can succeed');
  assert.ok(rejected.length >= 1, 'At least one concurrent refresh request must be rejected');

  // Verify database integrity: exactly one session exists for this user
  const userCheck = await pool.query('SELECT id FROM users WHERE email = $1;', [email.toLowerCase()]);
  const sessionCheck = await pool.query('SELECT count(*) FROM sessions WHERE user_id = $1;', [userCheck.rows[0].id]);
  assert.equal(sessionCheck.rows[0].count, '1', 'No orphaned sessions created');
});
