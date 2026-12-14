import test from 'node:test';
import assert from 'node:assert/strict';
import { PasswordService } from '../src/auth/services/password.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { RateLimiterService } from '../src/auth/services/rate-limiter.service.js';
import { RegisterDto } from '../src/auth/dto/register.dto.js';
import { LoginDto } from '../src/auth/dto/login.dto.js';
import { RefreshTokenDto } from '../src/auth/dto/refresh-token.dto.js';
import { resolveJwtSecret } from '../src/config/jwt-secret.js';

test('JWT configuration requires an explicit key outside development and test', () => {
  assert.throws(() => resolveJwtSecret('', 'production'), /JWT_SECRET/);
  assert.throws(() => resolveJwtSecret('short', 'staging'), /JWT_SECRET/);
  const configuredKey = 'a'.repeat(32);
  assert.equal(resolveJwtSecret(configuredKey, 'production'), configuredKey);
  const localKey = resolveJwtSecret('', 'development');
  assert.match(localKey, /^[0-9a-f]{64}$/);
  assert.equal(resolveJwtSecret('', 'development'), localKey);
});

test('PasswordService: Argon2id hashes and verifies passwords correctly', async () => {
  const passwordService = new PasswordService();
  const rawPassword = 'StrongP@ssw0rd2026!';

  const hash = await passwordService.hashPassword(rawPassword);

  // Must be valid Argon2id hash format
  assert.ok(hash.startsWith('$argon2id$v=19$'), 'Hash must start with standard Argon2id signature');
  assert.ok(hash.includes('m=65536,t=3,p=4'), 'Hash must contain required memory/time/parallelism parameters');

  // Verification success
  const isValid = await passwordService.verifyPassword(hash, rawPassword);
  assert.equal(isValid, true, 'Correct password must verify successfully');

  // Verification failure
  const isWrongValid = await passwordService.verifyPassword(hash, 'WrongPassword#999');
  assert.equal(isWrongValid, false, 'Wrong password must be rejected');
});

test('PasswordService: Argon2id hashes and verifies security PINs correctly', async () => {
  const passwordService = new PasswordService();
  const rawPin = '123456';

  const hash = await passwordService.hashPin(rawPin);
  assert.ok(hash.startsWith('$argon2id$v=19$'), 'PIN hash must use Argon2id');

  const isValid = await passwordService.verifyPin(hash, rawPin);
  assert.equal(isValid, true, 'Correct PIN must verify');

  const isWrongValid = await passwordService.verifyPin(hash, '654321');
  assert.equal(isWrongValid, false, 'Wrong PIN must be rejected');
});

test('TokenService: JWT Access Token creation and validation', async () => {
  const tokenService = new TokenService('test_jwt_secret_key_1234567890123456');

  const payload = {
    sub: 'usr_test_uuid_123',
    email: 'test@finflow.local',
    sessionId: 'sess_uuid_456',
    kycStatus: 'VERIFIED'
  };

  const token = tokenService.generateAccessToken(payload);
  assert.ok(typeof token === 'string' && token.split('.').length === 3, 'JWT must have 3 segments');

  const decoded = tokenService.verifyAccessToken(token);
  assert.equal(decoded.sub, payload.sub);
  assert.equal(decoded.email, payload.email);
  assert.equal(decoded.sessionId, payload.sessionId);
  assert.equal(decoded.kycStatus, payload.kycStatus);
});

test('TokenService: Hashed Refresh Token generation (Raw never stored)', async () => {
  const tokenService = new TokenService();

  const { rawToken, tokenHash, expiresAt } = tokenService.generateRefreshToken();

  assert.equal(rawToken.length, 64, 'Raw refresh token must be 32 bytes hex (64 chars)');
  assert.equal(tokenHash.length, 64, 'Token hash must be SHA-256 (64 hex chars)');
  assert.notEqual(rawToken, tokenHash, 'Raw token and hash must never be identical');
  assert.equal(tokenService.hashToken(rawToken), tokenHash, 'Hash must be reproducible from raw token');
  assert.ok(expiresAt.getTime() > Date.now(), 'Expiration must be in future');
});

test('RateLimiterService: Sliding-window throttling blocks brute force', async () => {
  const limiter = new RateLimiterService();
  const key = 'login:test_ip:user@test.local';

  // 3 allowed attempts
  for (let i = 0; i < 3; i++) {
    const check = limiter.check(key, 3, 5000);
    assert.equal(check.allowed, true);
    limiter.record(key, 5000);
  }

  // 4th attempt blocked
  const blockedCheck = limiter.check(key, 3, 5000);
  assert.equal(blockedCheck.allowed, false);
  assert.ok(blockedCheck.retryAfterSeconds > 0);

  // Reset unlocks
  limiter.reset(key);
  const resetCheck = limiter.check(key, 3, 5000);
  assert.equal(resetCheck.allowed, true);
});

test('DTO Validation: RegisterDto strict input checks', () => {
  // Valid DTO
  const valid = RegisterDto.validate({
    email: 'alex@example.com',
    password: 'SecurePassword123!',
    fullName: 'Alex Morgan',
    pin: '1234'
  });
  assert.equal(valid.valid, true);

  // Invalid email
  const badEmail = RegisterDto.validate({
    email: 'not-an-email',
    password: 'SecurePassword123!',
    fullName: 'Alex Morgan',
    pin: '1234'
  });
  assert.equal(badEmail.valid, false);

  // Weak password (no number/special char)
  const weakPass = RegisterDto.validate({
    email: 'alex@example.com',
    password: 'weakpassword',
    fullName: 'Alex Morgan',
    pin: '1234'
  });
  assert.equal(weakPass.valid, false);

  // Invalid PIN (letters)
  const badPin = RegisterDto.validate({
    email: 'alex@example.com',
    password: 'SecurePassword123!',
    fullName: 'Alex Morgan',
    pin: 'abcd'
  });
  assert.equal(badPin.valid, false);
});
