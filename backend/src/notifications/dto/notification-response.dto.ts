export interface NotificationResponseDto {
  id: string;
  userId: string;
  eventKey: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface PaginatedNotificationsDto {
  notifications: NotificationResponseDto[];
  unreadCount: number;
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

export function formatNotificationRow(row: any): NotificationResponseDto {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    eventKey: String(row.event_key),
    type: String(row.type),
    title: String(row.title),
    message: String(row.message),
    read: Boolean(row.read),
    metadata: row.metadata || {},
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString()
  };
}
