import crypto from 'node:crypto';
import { StructuredLogger } from '../common/logger/structured-logger.service.js';
import { ConfigService } from '../config/config.service.js';

export class IdempotencyService {
  constructor(logger, config) {
    this.logger = logger;
    this.config = config;
    this.records = new Map();
    this.logger.setContext('IdempotencyService');
  }

  makeCompoundKey(userId, key) {
    return `${userId}:${key}`;
  }

  computeHash(payload) {
    const serialized = JSON.stringify(payload || {}, (key, value) =>
      typeof value === 'bigint' ? value.toString() : value
    );
    return crypto.createHash('sha256').update(serialized).digest('hex');
  }

  async acquireLock(userId, key, endpoint, payload) {
    if (!key) {
      return { isCached: false };
    }

    const compoundKey = this.makeCompoundKey(userId, key);
    const existing = this.records.get(compoundKey);
    const now = new Date();
    const requestHash = this.computeHash(payload);

    if (existing) {
      if (existing.status === 'COMPLETED') {
        this.logger.debug(`Idempotency cache hit for key ${key} (User: ${userId})`);
        return {
          isCached: true,
          statusCode: existing.statusCode,
          responseBody: existing.responseBody
        };
      }

      if (existing.status === 'PROCESSING') {
        // ZOMBIE LOCK RECOVERY CHECK
        if (existing.expiresAt > now) {
          this.logger.warn(`Concurrent request in flight for key ${key} (User: ${userId})`);
          throw new Error(`Financial operation with key '${key}' is currently processing`);
        } else {
          this.logger.warn(`Recovered from zombie idempotency lock for key ${key} (Expired at ${existing.expiresAt.toISOString()})`);
        }
      }
    }

    const ttlSeconds = this.config.get('idempotencyTtlSeconds');
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

    this.records.set(compoundKey, {
      key,
      userId,
      endpoint,
      requestHash,
      status: 'PROCESSING',
      expiresAt,
      createdAt: now,
      updatedAt: now
    });

    this.logger.debug(`Acquired idempotency lock for key ${key} (Expires in ${ttlSeconds}s)`);
    return { isCached: false };
  }

  async markComplete(userId, key, statusCode, responseBody) {
    if (!key) return;
    const compoundKey = this.makeCompoundKey(userId, key);
    const existing = this.records.get(compoundKey);

    if (existing) {
      existing.status = 'COMPLETED';
      existing.statusCode = statusCode;
      existing.responseBody = responseBody;
      existing.updatedAt = new Date();
      this.logger.debug(`Marked idempotency key ${key} as COMPLETED`);
    }
  }

  async markFailed(userId, key) {
    if (!key) return;
    const compoundKey = this.makeCompoundKey(userId, key);
    const existing = this.records.get(compoundKey);

    if (existing) {
      existing.status = 'FAILED';
      existing.updatedAt = new Date();
      this.logger.debug(`Marked idempotency key ${key} as FAILED`);
    }
  }
}
