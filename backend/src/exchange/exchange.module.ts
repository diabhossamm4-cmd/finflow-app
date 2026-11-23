import { Module } from '@nestjs/common';
import { ExchangeController } from './controllers/exchange.controller.js';
import { ExchangeService } from './services/exchange.service.js';
import { MockFxProvider } from './services/mock-fx-provider.js';
import { PostgresLedgerService } from '../ledger/postgres-ledger.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  imports: [AuthModule, KycModule],
  controllers: [ExchangeController],
  providers: [
    {
      provide: 'FxRateProvider',
      useClass: MockFxProvider
    },
    {
      provide: ExchangeService,
      useFactory: (pool: any, fxProvider: any, ledgerService: PostgresLedgerService) =>
        new ExchangeService(pool, fxProvider, ledgerService),
      inject: [PG_POOL, 'FxRateProvider', PostgresLedgerService]
    }
  ],
  exports: [ExchangeService]
})
export class ExchangeModule {}
