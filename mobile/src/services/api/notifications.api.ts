import { apiClient } from './client';
import { normalizeApiError } from '../../utils/error-mapping';
import { PaginatedNotificationsResponse } from '../../types/notification.types';

export const NotificationsApi = {
  async listNotifications(params?: { limit?: number; offset?: number }): Promise<PaginatedNotificationsResponse> {
    try {
      const response = await apiClient.get<PaginatedNotificationsResponse>('/api/notifications', {
        params: {
          limit: params?.limit ?? 50,
          offset: params?.offset ?? 0
        }
      });
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  async markAsRead(id: string): Promise<{ success: boolean }> {
    try {
      const response = await apiClient.patch<{ success: boolean }>(`/api/notifications/${id}/read`);
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  async markAllAsRead(): Promise<{ success: boolean; count: number }> {
    try {
      const response = await apiClient.post<{ success: boolean; count: number }>('/api/notifications/read-all');
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }
};
