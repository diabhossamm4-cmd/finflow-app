import { Injectable, Inject } from '@nestjs/common';
import { PG_POOL } from '../../database/database.module.js';
import {
  NotificationResponseDto,
  PaginatedNotificationsDto,
  formatNotificationRow
} from '../dto/notification-response.dto.js';

export interface CreateNotificationParams {
  eventKey: string;
  type: string;
  title: string;
  message: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class NotificationsService {
  constructor(@Inject(PG_POOL) private readonly pool: any) {}

  /**
   * Creates a user-scoped in-app notification with deduplication.
   * ON CONFLICT (user_id, event_key) DO NOTHING guarantees idempotency.
   */
  async createNotification(
    userId: string,
    params: CreateNotificationParams,
    client?: any
  ): Promise<NotificationResponseDto | null> {
    const db = client || this.pool;
    try {
      const res = await db.query(
        `INSERT INTO notifications (id, user_id, event_key, type, title, message, metadata, read, created_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, false, NOW())
         ON CONFLICT (user_id, event_key) DO NOTHING
         RETURNING *;`,
        [
          userId,
          params.eventKey,
          params.type,
          params.title,
          params.message,
          params.metadata ? JSON.stringify(params.metadata) : null
        ]
      );

      if (res.rows.length === 0) {
        return null;
      }
      return formatNotificationRow(res.rows[0]);
    } catch {
      return null;
    }
  }

  /**
   * Retrieves paginated notifications and total unread count for the user.
   */
  async listNotifications(
    userId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<PaginatedNotificationsDto> {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rowsRes, countRes, unreadRes] = await Promise.all([
      this.pool.query(
        `SELECT * FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2 OFFSET $3;`,
        [userId, safeLimit, safeOffset]
      ),
      this.pool.query(
        `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1;`,
        [userId]
      ),
      this.pool.query(
        `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND read = false;`,
        [userId]
      )
    ]);

    const total = Number(countRes.rows[0]?.count || 0);
    const unreadCount = Number(unreadRes.rows[0]?.count || 0);
    const notifications = rowsRes.rows.map(formatNotificationRow);

    return {
      notifications,
      unreadCount,
      pagination: {
        total,
        limit: safeLimit,
        offset: safeOffset,
        hasMore: safeOffset + notifications.length < total
      }
    };
  }

  /**
   * Marks a single notification as read, strictly enforcing ownership.
   */
  async markAsRead(userId: string, notificationId: string): Promise<{ success: boolean }> {
    const res = await this.pool.query(
      `UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2 RETURNING id;`,
      [notificationId, userId]
    );

    if (res.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Notification not found');
      err.statusCode = 404;
      throw err;
    }

    return { success: true };
  }

  /**
   * Marks all unread notifications as read for the user.
   */
  async markAllAsRead(userId: string): Promise<{ success: boolean; count: number }> {
    const res = await this.pool.query(
      `UPDATE notifications SET read = true WHERE user_id = $1 AND read = false RETURNING id;`,
      [userId]
    );

    return {
      success: true,
      count: res.rowCount || 0
    };
  }
}
