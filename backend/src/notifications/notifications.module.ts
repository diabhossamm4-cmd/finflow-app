import { Module } from '@nestjs/common';
import { NotificationsController } from './controllers/notifications.controller.js';
import { NotificationsService } from './services/notifications.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [
    {
      provide: NotificationsService,
      useFactory: (pool: any) => new NotificationsService(pool),
      inject: [PG_POOL]
    }
  ],
  exports: [NotificationsService]
})
export class NotificationsModule {}
