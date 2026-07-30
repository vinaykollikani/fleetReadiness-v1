import { request } from './api';
import type { AppUserRole, UserListFilters, UserListItem, UserListResponse } from '@/types/user';

function buildQuery(filters: UserListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const userApi = {
  list: (accessToken: string, filters: UserListFilters = {}): Promise<UserListResponse> =>
    request<UserListResponse>(`/v1/users${buildQuery(filters)}`, { accessToken, raw: true }),

  updateRole: (accessToken: string, id: string, role: AppUserRole): Promise<UserListItem> =>
    request<UserListItem>(`/v1/users/${id}/role`, { method: 'PATCH', accessToken, body: { role } }),
};
