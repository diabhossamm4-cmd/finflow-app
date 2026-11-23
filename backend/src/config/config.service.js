export class ConfigService {
  constructor() {
    this.config = {
      port: parseInt(process.env.PORT || '3000', 10),
      environment: process.env.NODE_ENV || 'development',
      databaseUrl: process.env.DATABASE_URL || 'postgresql://finflow:secret@localhost:5432/finflow_prod?schema=public',
      jwtSecret: process.env.JWT_SECRET || 'finflow-production-fallback-secret-key-32chars',
      idempotencyTtlSeconds: parseInt(process.env.IDEMPOTENCY_TTL_SECONDS || '120', 10)
    };
  }

  get(key) {
    return this.config[key];
  }

  get isProduction() {
    return this.config.environment === 'production';
  }
}
