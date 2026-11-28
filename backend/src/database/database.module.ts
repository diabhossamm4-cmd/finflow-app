import { Global, Module, OnApplicationShutdown, Inject } from '@nestjs/common';
import pg from 'pg';
import { PostgresLedgerService } from '../ledger/postgres-ledger.service.js';
import { AuditService } from '../common/audit/audit.service.js';

export const PG_POOL = 'PG_POOL';

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: () => {
        const pool = new pg.Pool({
          host: process.env.PGHOST || '127.0.0.1',
          port: parseInt(process.env.PGPORT || '5432', 10),
          user: process.env.PGUSER || process.env.USER || 'mac',
          password: process.env.PGPASSWORD || '',
          database: process.env.PGDATABASE || 'finflow_test_db',
          max: 20,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 5000
        });
        return pool;
      }
    },
    {
      provide: PostgresLedgerService,
      useFactory: (pool: any) => new PostgresLedgerService(pool),
      inject: [PG_POOL]
    },
    {
      provide: AuditService,
      useFactory: (pool: any) => new AuditService(pool),
      inject: [PG_POOL]
    }
  ],
  exports: [PG_POOL, PostgresLedgerService, AuditService]
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown() {
    try {
      await this.pool.end();
    } catch {
      // Ignore cleanup error on shutdown
    }
  }
}
