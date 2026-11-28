import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { WalletModule } from './wallet/wallet.module.js';
import { ExchangeModule } from './exchange/exchange.module.js';
import { BeneficiaryModule } from './beneficiary/beneficiary.module.js';
import { TransferModule } from './transfer/transfer.module.js';
import { KycModule } from './kyc/kyc.module.js';
import { TransactionsModule } from './transactions/transactions.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { StructuredLogger } from './common/logger/structured-logger.service.js';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuthModule,
    WalletModule,
    ExchangeModule,
    BeneficiaryModule,
    TransferModule,
    KycModule,
    TransactionsModule,
    NotificationsModule
  ],
  providers: [StructuredLogger]
})
export class AppModule {}
