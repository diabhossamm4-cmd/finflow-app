import { Module } from '@nestjs/common';
import { WalletController } from './controllers/wallet.controller.js';
import { WalletService } from './services/wallet.service.js';
import { PostgresLedgerService } from '../ledger/postgres-ledger.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  imports: [AuthModule],
  controllers: [WalletController],
  providers: [
    {
      provide: WalletService,
      useFactory: (pool: any, ledgerService: PostgresLedgerService) =>
        new WalletService(pool, ledgerService),
      inject: [PG_POOL, PostgresLedgerService]
    }
  ],
  exports: [WalletService]
})
export class WalletModule {}
