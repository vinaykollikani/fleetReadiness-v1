import { request } from './api';
import type { CreatePartPayload, PartListFilters, PartListItem, PartListResponse } from '@/types/part';

function buildQuery(filters: PartListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const partApi = {
  list: (accessToken: string, filters: PartListFilters = {}): Promise<PartListResponse> =>
    request<PartListResponse>(`/v1/parts${buildQuery(filters)}`, { accessToken, raw: true }),

  create: (accessToken: string, payload: CreatePartPayload): Promise<PartListItem> =>
    request<PartListItem>('/v1/parts', { method: 'POST', accessToken, body: payload }),
};
