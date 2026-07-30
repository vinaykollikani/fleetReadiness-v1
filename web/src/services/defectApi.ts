import { request } from './api';
import type {
  CreateDefectPayload,
  DefectDetail,
  DefectListFilters,
  DefectListItem,
  DefectListResponse,
  LinkCaseResult,
  UpdateDefectPayload,
} from '@/types/defect';

function buildQuery(filters: DefectListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const defectApi = {
  list: (accessToken: string, filters: DefectListFilters = {}): Promise<DefectListResponse> =>
    request<DefectListResponse>(`/v1/defects${buildQuery(filters)}`, { accessToken, raw: true }),

  getById: (accessToken: string, id: string): Promise<DefectDetail> => request<DefectDetail>(`/v1/defects/${id}`, { accessToken }),

  create: (accessToken: string, payload: CreateDefectPayload): Promise<DefectListItem> => {
    const formData = new FormData();
    formData.set('asset_id', payload.asset_id);
    formData.set('title', payload.title);
    if (payload.description) formData.set('description', payload.description);
    formData.set('severity', payload.severity);
    (payload.photos ?? []).forEach((photo) => formData.append('photos', photo));

    return request<DefectListItem>('/v1/defects', { method: 'POST', accessToken, body: formData });
  },

  update: (accessToken: string, id: string, payload: UpdateDefectPayload): Promise<DefectListItem> =>
    request<DefectListItem>(`/v1/defects/${id}`, { method: 'PATCH', accessToken, body: payload }),

  linkCase: (accessToken: string, id: string, caseId: string): Promise<LinkCaseResult> =>
    request<LinkCaseResult>(`/v1/defects/${id}/case`, { method: 'POST', accessToken, body: { case_id: caseId } }),
};
