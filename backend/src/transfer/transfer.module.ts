import { Module } from '@nestjs/common';
import { PostgresLedgerService } from '../ledger/postgres-ledger.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { PasswordService } from '../auth/services/password.service.js';
import { KycModule } from '../kyc/kyc.module.js';
import { KycLimitService } from '../kyc/services/kyc-limit.service.js';
import { TransferController } from './controllers/transfer.controller.js';
import { TransferService } from './services/transfer.service.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  imports: [AuthModule, KycModule],
  controllers: [TransferController],
  providers: [
    {
      provide: TransferService,
      useFactory: (
        pool: any,
        ledgerService: PostgresLedgerService,
        passwordService: PasswordService,
        kycLimitService: KycLimitService
      ) => new TransferService(pool, ledgerService, passwordService, undefined, kycLimitService),
      inject: [PG_POOL, PostgresLedgerService, PasswordService, KycLimitService]
    }
  ],
  exports: [TransferService]
})
export class TransferModule {}
