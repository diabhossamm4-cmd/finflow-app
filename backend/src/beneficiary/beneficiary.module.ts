import { Module } from '@nestjs/common';
import { BeneficiaryController } from './controllers/beneficiary.controller.js';
import { BeneficiaryService } from './services/beneficiary.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  imports: [AuthModule],
  controllers: [BeneficiaryController],
  providers: [
    {
      provide: BeneficiaryService,
      useFactory: (pool: any) => new BeneficiaryService(pool),
      inject: [PG_POOL]
    }
  ],
  exports: [BeneficiaryService]
})
export class BeneficiaryModule {}
