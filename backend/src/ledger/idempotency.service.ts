import { Injectable, ConflictException } from '@nestjs/common';
import crypto from 'node:crypto';
import { StructuredLogger } from '../common/logger/structured-logger.service.js';
import { ConfigService } from '../config/config.service.js';

export interface IdempotencyCheckResult {
  isCached: boolean;
  statusCode?: number;
  responseBody?: any;
}

export interface StoredIdempotencyRecord {
  key: string;
  userId: string;
  endpoint: string;
  requestHash: string;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  statusCode?: number;
  responseBody?: any;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class IdempotencyService {
  // In-memory backing store for local testing and high-speed lock arbitration
  private readonly records = new Map<string, StoredIdempotencyRecord>();

  constructor(
    private readonly logger: StructuredLogger,
    private readonly config: ConfigService
  ) {
    this.logger.setContext('IdempotencyService');
  }

  private makeCompoundKey(userId: string, key: string): string {
    return `${userId}:${key}`;
  }

  computeHash(payload: any): string {
    const serialized = JSON.stringify(payload || {}, (key, value) =>
      typeof value === 'bigint' ? value.toString() : value
    );
    return crypto.createHash('sha256').update(serialized).digest('hex');
  }

  /**
   * Acquires an idempotency lock.
   * Recovers safely from zombie locks (records left in PROCESSING past their expiresAt TTL).
   */
  async acquireLock(userId: string, key: string, endpoint: string, payload: any): Promise<IdempotencyCheckResult> {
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
          // Lock is still active and valid -> Return 409 Conflict
          this.logger.warn(`Concurrent request in flight for key ${key} (User: ${userId})`);
          throw new ConflictException(`Financial operation with key '${key}' is currently processing`);
        } else {
          // Lock has expired! The previous attempt crashed or timed out.
          this.logger.warn(`Recovered from zombie idempotency lock for key ${key} (Expired at ${existing.expiresAt.toISOString()})`);
          // Safely overwrite and recover lock
        }
      }
    }

    // Set new lock with TTL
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

  async markComplete(userId: string, key: string, statusCode: number, responseBody: any): Promise<void> {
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

  async markFailed(userId: string, key: string): Promise<void> {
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
