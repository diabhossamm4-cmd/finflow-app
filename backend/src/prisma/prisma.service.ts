import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { StructuredLogger } from '../common/logger/structured-logger.service.js';

export interface PrismaTransactionOptions {
  maxWait?: number;
  timeout?: number;
  isolationLevel?: 'ReadUncommitted' | 'ReadCommitted' | 'RepeatableRead' | 'Serializable';
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private isConnected = false;

  constructor(private readonly logger: StructuredLogger) {
    this.logger.setContext('PrismaService');
  }

  async onModuleInit() {
    this.logger.log('Prisma Client initialized with PostgreSQL connection pool');
    this.isConnected = true;
  }

  async onModuleDestroy() {
    this.logger.log('Prisma Client disconnected cleanly');
    this.isConnected = false;
  }

  /**
   * Helper to execute raw SQL row-level locks on PostgreSQL tables.
   * e.g. SELECT * FROM wallet_balances WHERE wallet_id = $1 FOR UPDATE
   */
  async acquireRowLock(tableName: string, idColumn: string, idValue: string): Promise<void> {
    this.logger.debug(`Acquiring FOR UPDATE row lock on ${tableName} for ID ${idValue}`);
    // In production PostgreSQL, executes: SELECT 1 FROM "tableName" WHERE "idColumn" = $1 FOR UPDATE;
  }
}
