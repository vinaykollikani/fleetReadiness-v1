import { request } from './api';
import type {
  AvailableTechnician,
  CreateTechnicianPayload,
  PerformancePeriod,
  TechnicianDetail,
  TechnicianListFilters,
  TechnicianListItem,
  TechnicianListResponse,
  TechnicianPerformance,
  UpdateTechnicianPayload,
  UpsertSkillPayload,
} from '@/types/technician';

interface TechnicianListResponseRaw {
  data: TechnicianListItem[];
}

function buildQuery(filters: TechnicianListFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const technicianApi = {
  available: (accessToken: string, params: { skillName: string; locationId?: string }): Promise<AvailableTechnician[]> => {
    const query = new URLSearchParams();
    query.set('skill_name', params.skillName);
    if (params.locationId) query.set('location_id', params.locationId);
    return request<AvailableTechnician[]>(`/v1/technicians/available?${query.toString()}`, { accessToken });
  },

  /** Used when a case has no required skill to search by — GET /technicians/available
   * requires skill_name, so this falls back to the general list filtered to available.
   * `availableOnly` defaults true for that assignment use case; pass false for a plain
   * name search (e.g. an "assigned to" list filter, where any technician should match). */
  list: (accessToken: string, params: { search?: string; availableOnly?: boolean } = {}): Promise<TechnicianListItem[]> => {
    const query = new URLSearchParams();
    if (params.availableOnly ?? true) query.set('available', 'true');
    query.set('limit', '20');
    if (params.search) query.set('search', params.search);
    return request<TechnicianListResponseRaw>(`/v1/technicians?${query.toString()}`, { accessToken, raw: true }).then((res) => res.data);
  },

  /** Full paginated list for the /technicians page — supports status/skill/location
   * filters that the plain `list()` combobox helper above doesn't need. */
  listPaged: (accessToken: string, filters: TechnicianListFilters = {}): Promise<TechnicianListResponse> =>
    request<TechnicianListResponse>(`/v1/technicians${buildQuery(filters)}`, { accessToken, raw: true }),

  getById: (accessToken: string, id: string): Promise<TechnicianDetail> => request<TechnicianDetail>(`/v1/technicians/${id}`, { accessToken }),

  create: (accessToken: string, payload: CreateTechnicianPayload): Promise<TechnicianDetail> =>
    request<TechnicianDetail>('/v1/technicians', { method: 'POST', accessToken, body: payload }),

  update: (accessToken: string, id: string, payload: UpdateTechnicianPayload): Promise<TechnicianDetail> =>
    request<TechnicianDetail>(`/v1/technicians/${id}`, { method: 'PATCH', accessToken, body: payload }),

  performance: (accessToken: string, id: string, period: PerformancePeriod = 'all_time'): Promise<TechnicianPerformance> =>
    request<TechnicianPerformance>(`/v1/technicians/${id}/performance?period=${period}`, { accessToken }),

  upsertSkill: (accessToken: string, id: string, payload: UpsertSkillPayload) =>
    request(`/v1/technicians/${id}/skills`, { method: 'POST', accessToken, body: payload }),

  deleteSkill: (accessToken: string, id: string, skillName: string): Promise<void> =>
    request<void>(`/v1/technicians/${id}/skills/${encodeURIComponent(skillName)}`, { method: 'DELETE', accessToken }),
};
