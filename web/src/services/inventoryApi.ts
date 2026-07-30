import { request } from './api';
import type { AdjustInventoryPayload, InventoryListFilters, InventoryListResponse, InventoryRow, ReorderAlert } from '@/types/part';

function buildQuery(filters: InventoryListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const inventoryApi = {
  // The backend endpoint has no `limit` query param (it always returns the full,
  // severity-sorted list) — callers that only need a count or a preview slice do so
  // client-side.
  reorderAlerts: (accessToken: string): Promise<ReorderAlert[]> => request<ReorderAlert[]>('/v1/inventory/reorder-alerts', { accessToken }),

  list: (accessToken: string, filters: InventoryListFilters = {}): Promise<InventoryListResponse> =>
    request<InventoryListResponse>(`/v1/inventory${buildQuery(filters)}`, { accessToken, raw: true }),

  adjust: (accessToken: string, payload: AdjustInventoryPayload): Promise<InventoryRow> =>
    request<InventoryRow>('/v1/inventory/adjust', { method: 'POST', accessToken, body: payload }),
};
