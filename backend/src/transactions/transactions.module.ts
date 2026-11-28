import { Module } from '@nestjs/common';
import { TransactionsController } from './controllers/transactions.controller.js';
import { TransactionsService } from './services/transactions.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  imports: [AuthModule],
  controllers: [TransactionsController],
  providers: [
    {
      provide: TransactionsService,
      useFactory: (pool: any) => new TransactionsService(pool),
      inject: [PG_POOL]
    }
  ],
  exports: [TransactionsService]
})
export class TransactionsModule {}
