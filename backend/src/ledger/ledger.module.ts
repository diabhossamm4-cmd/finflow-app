import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service.js';
import { IdempotencyService } from './idempotency.service.js';
import { StructuredLogger } from '../common/logger/structured-logger.service.js';

@Module({
  providers: [LedgerService, IdempotencyService, StructuredLogger],
  exports: [LedgerService, IdempotencyService]
})
export class LedgerModule {}
