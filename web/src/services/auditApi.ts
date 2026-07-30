import { ApiError, API_BASE_URL, request } from './api';
import type { AuditLogExportFilters, AuditLogListFilters, AuditLogListResponse } from '@/types/auditLog';

function buildQuery(filters: AuditLogListFilters | AuditLogExportFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const auditApi = {
  list: (accessToken: string, filters: AuditLogListFilters = {}): Promise<AuditLogListResponse> =>
    request<AuditLogListResponse>(`/v1/audit-log${buildQuery(filters)}`, { accessToken, raw: true }),

  // Requires a Bearer token, so it can't be a plain link — fetch the CSV authenticated
  // and save the resulting blob client-side.
  exportCsv: async (accessToken: string, filters: AuditLogExportFilters): Promise<void> => {
    const res = await fetch(`${API_BASE_URL}/v1/audit-log/export${buildQuery(filters)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new ApiError('Failed to export the audit log', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `audit-log-${filters.date_from.split('T')[0]}-${filters.date_to.split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
