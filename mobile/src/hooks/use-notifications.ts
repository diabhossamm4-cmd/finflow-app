import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { NotificationsApi } from '../services/api/notifications.api';
import { PaginatedNotificationsResponse } from '../types/notification.types';

export const NOTIFICATIONS_QUERY_KEY = 'notifications';

export function useNotificationsQuery(params?: { limit?: number; offset?: number }) {
  return useQuery<PaginatedNotificationsResponse>({
    queryKey: [NOTIFICATIONS_QUERY_KEY, params],
    queryFn: () => NotificationsApi.listNotifications(params),
    staleTime: 15_000,
    refetchInterval: 30_000 // Poll background updates
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => NotificationsApi.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [NOTIFICATIONS_QUERY_KEY] });
    }
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => NotificationsApi.markAllAsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [NOTIFICATIONS_QUERY_KEY] });
    }
  });
}
