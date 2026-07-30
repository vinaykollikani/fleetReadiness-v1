import { request } from './api';
import type { Notification, NotificationListFilters, NotificationListResponse } from '@/types/notification';

function buildQuery(filters: NotificationListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const notificationApi = {
  list: (accessToken: string, filters: NotificationListFilters = {}): Promise<NotificationListResponse> =>
    request<NotificationListResponse>(`/v1/notifications${buildQuery(filters)}`, { accessToken, raw: true }),

  markRead: (accessToken: string, id: string): Promise<Notification> =>
    request<Notification>(`/v1/notifications/${id}/read`, { method: 'PATCH', accessToken }),

  markAllRead: (accessToken: string): Promise<{ updated: number }> =>
    request<{ updated: number }>('/v1/notifications/read-all', { method: 'PATCH', accessToken }),
};
