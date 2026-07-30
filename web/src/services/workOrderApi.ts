import { request } from './api';
import type {
  CreateWorkOrderPayload,
  UpdateWorkOrderPayload,
  WorkOrderDetail,
  WorkOrderListFilters,
  WorkOrderListResponse,
  WorkOrderStats,
} from '@/types/workOrder';

function buildQuery(filters: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const workOrderApi = {
  list: (accessToken: string, filters: WorkOrderListFilters = {}): Promise<WorkOrderListResponse> => {
    const { myOrders, ...rest } = filters;
    return request<WorkOrderListResponse>(
      `/v1/work-orders${buildQuery({ ...rest, my_orders: myOrders })}`,
      { accessToken, raw: true }
    );
  },

  getById: (accessToken: string, id: string): Promise<WorkOrderDetail> => request<WorkOrderDetail>(`/v1/work-orders/${id}`, { accessToken }),

  create: (accessToken: string, payload: CreateWorkOrderPayload): Promise<WorkOrderDetail> =>
    request<WorkOrderDetail>('/v1/work-orders', { method: 'POST', accessToken, body: payload }),

  getStats: (accessToken: string): Promise<WorkOrderStats> => request<WorkOrderStats>('/v1/work-orders/stats', { accessToken }),

  update: (accessToken: string, id: string, payload: UpdateWorkOrderPayload): Promise<WorkOrderDetail> =>
    request<WorkOrderDetail>(`/v1/work-orders/${id}`, { method: 'PATCH', accessToken, body: payload }),

  uploadPhotos: (accessToken: string, id: string, photos: File[]): Promise<{ photo_urls: string[] }> => {
    const formData = new FormData();
    photos.forEach((photo) => formData.append('photos', photo));
    return request<{ photo_urls: string[] }>(`/v1/work-orders/${id}/photos`, { method: 'POST', accessToken, body: formData });
  },
};
