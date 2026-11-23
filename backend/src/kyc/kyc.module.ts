import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { KycController } from './controllers/kyc.controller.js';
import { KycService } from './services/kyc.service.js';
import { KycLimitService } from './services/kyc-limit.service.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  imports: [AuthModule],
  controllers: [KycController],
  providers: [
    {
      provide: KycLimitService,
      useFactory: (pool: any) => new KycLimitService(pool),
      inject: [PG_POOL]
    },
    {
      provide: KycService,
      useFactory: (pool: any, kycLimitService: KycLimitService) =>
        new KycService(pool, kycLimitService),
      inject: [PG_POOL, KycLimitService]
    }
  ],
  exports: [KycService, KycLimitService]
})
export class KycModule {}
