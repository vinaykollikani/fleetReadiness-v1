import { request } from './api';
import type { CaseDetail, CaseListFilters, CaseListItem, CaseListResponse, CaseStats, CreateCasePayload, UpdateCasePayload } from '@/types/case';

function buildQuery(filters: CaseListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const caseApi = {
  list: (accessToken: string, filters: CaseListFilters = {}): Promise<CaseListResponse> =>
    request<CaseListResponse>(`/v1/cases${buildQuery(filters)}`, { accessToken, raw: true }),

  getById: (accessToken: string, id: string): Promise<CaseDetail> => request<CaseDetail>(`/v1/cases/${id}`, { accessToken }),

  getStats: (accessToken: string): Promise<CaseStats> => request<CaseStats>('/v1/cases/stats', { accessToken }),

  create: (accessToken: string, payload: CreateCasePayload): Promise<CaseListItem> =>
    request<CaseListItem>('/v1/cases', { method: 'POST', accessToken, body: payload }),

  update: (accessToken: string, id: string, payload: UpdateCasePayload): Promise<CaseListItem> =>
    request<CaseListItem>(`/v1/cases/${id}`, { method: 'PATCH', accessToken, body: payload }),
};
