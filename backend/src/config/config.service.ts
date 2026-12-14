import { Injectable } from '@nestjs/common';
import { resolveJwtSecret } from './jwt-secret.js';

export interface AppConfig {
  port: number;
  environment: 'development' | 'production' | 'test';
  jwtSecret: string;
  idempotencyTtlSeconds: number;
}

@Injectable()
export class ConfigService {
  private readonly config: AppConfig;

  constructor() {
    this.config = {
      port: parseInt(process.env.PORT || '3000', 10),
      environment: (process.env.NODE_ENV as any) || 'development',
      jwtSecret: resolveJwtSecret(),
      idempotencyTtlSeconds: parseInt(process.env.IDEMPOTENCY_TTL_SECONDS || '120', 10) // 2 minutes default TTL
    };
  }

  get<K extends keyof AppConfig>(key: K): AppConfig[K] {
    return this.config[key];
  }

  get isProduction(): boolean {
    return this.config.environment === 'production';
  }
}
