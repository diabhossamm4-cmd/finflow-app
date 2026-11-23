import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { StructuredLogger } from '../common/logger/structured-logger.service.js';

@Global()
@Module({
  providers: [PrismaService, StructuredLogger],
  exports: [PrismaService]
})
export class PrismaModule {}
