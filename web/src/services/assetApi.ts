import { request } from './api';
import type {
  AssetDetail,
  AssetListFilters,
  AssetListResponse,
  AssetLifecycleEvent,
  CreateAssetPayload,
  UpdateAssetPayload,
} from '@/types/asset';
import type { LocationListItem } from '@/types/location';

function buildQuery(filters: AssetListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const assetApi = {
  list: (accessToken: string, filters: AssetListFilters = {}): Promise<AssetListResponse> =>
    request<AssetListResponse>(`/v1/assets${buildQuery(filters)}`, { accessToken, raw: true }),

  getById: (accessToken: string, id: string): Promise<AssetDetail> => request<AssetDetail>(`/v1/assets/${id}`, { accessToken }),

  lifecycle: (accessToken: string, id: string): Promise<AssetLifecycleEvent[]> =>
    request<AssetLifecycleEvent[]>(`/v1/assets/${id}/lifecycle`, { accessToken }),

  create: (accessToken: string, payload: CreateAssetPayload): Promise<AssetDetail> =>
    request<AssetDetail>('/v1/assets', { method: 'POST', accessToken, body: payload }),

  update: (accessToken: string, id: string, payload: UpdateAssetPayload): Promise<AssetDetail> =>
    request<AssetDetail>(`/v1/assets/${id}`, { method: 'PATCH', accessToken, body: payload }),

  // Not asset-specific — shared by the assets/technicians/inventory location dropdowns.
  getLocations: (accessToken: string): Promise<LocationListItem[]> => request<LocationListItem[]>('/v1/locations', { accessToken }),
};
