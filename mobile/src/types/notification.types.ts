export interface NotificationItem {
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

export interface NotificationPagination {
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface PaginatedNotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
  pagination: NotificationPagination;
}
