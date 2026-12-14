import { Injectable, Inject } from '@nestjs/common';

export interface AuditLogEntry {
  userId?: string | null;
  action: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  payload?: Record<string, any> | null;
}

@Injectable()
export class AuditService {
  constructor(@Inject('PG_POOL') private readonly pool: any) {}

  async log(entry: AuditLogEntry, client?: any): Promise<void> {
    const db = client || this.pool;
    try {
      await db.query(
        `INSERT INTO audit_logs (id, user_id, action, ip_address, user_agent, payload, timestamp)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW());`,
        [
          entry.userId || null,
          entry.action,
          entry.ipAddress || null,
          entry.userAgent || null,
          entry.payload ? JSON.stringify(entry.payload) : null
        ]
      );
    } catch (error) {
      if (client) throw error;
      // In audit logging, fail open to avoid blocking core financial transactions
    }
  }
}
