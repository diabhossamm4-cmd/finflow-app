import { Module } from '@nestjs/common';
import { AuthController } from './controllers/auth.controller.js';
import { UsersController } from './controllers/users.controller.js';
import { AuthService } from './services/auth.service.js';
import { PasswordService } from './services/password.service.js';
import { TokenService } from './services/token.service.js';
import { RateLimiterService } from './services/rate-limiter.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { EmailVerificationService } from './services/email-verification.service.js';
import { DevEmailDeliveryAdapter } from './adapters/email-delivery.adapter.js';
import { AuditService } from '../common/audit/audit.service.js';
import { ConfigService } from '../config/config.service.js';
import { PG_POOL } from '../database/database.module.js';

@Module({
  controllers: [AuthController, UsersController],
  providers: [
    PasswordService,
    RateLimiterService,
    {
      provide: TokenService,
      useFactory: (config: ConfigService) => new TokenService(config.get('jwtSecret')),
      inject: [ConfigService]
    },
    {
      provide: AuthService,
      useFactory: (pool: any, passwordService: PasswordService, tokenService: TokenService, rateLimiter: RateLimiterService) =>
        new AuthService(pool, passwordService, tokenService, rateLimiter),
      inject: [PG_POOL, PasswordService, TokenService, RateLimiterService]
    },
    {
      provide: EmailVerificationService,
      useFactory: (pool: any, auditService: AuditService) =>
        new EmailVerificationService(pool, auditService, new DevEmailDeliveryAdapter()),
      inject: [PG_POOL, AuditService]
    },
    {
      provide: JwtAuthGuard,
      useFactory: (tokenService: TokenService, authService: AuthService) =>
        new JwtAuthGuard(tokenService, authService),
      inject: [TokenService, AuthService]
    }
  ],
  exports: [AuthService, TokenService, JwtAuthGuard, PasswordService, EmailVerificationService]
})
export class AuthModule {}
