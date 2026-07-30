import { ApiError, API_BASE_URL, request } from './api';
import type {
  CreateDocumentPayload,
  DocumentDetail,
  DocumentListFilters,
  DocumentListResponse,
  DocumentSearchResult,
} from '@/types/document';

function buildQuery(filters: DocumentListFilters | { q: string; limit: number }): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const documentApi = {
  list: (accessToken: string, filters: DocumentListFilters = {}): Promise<DocumentListResponse> =>
    request<DocumentListResponse>(`/v1/documents${buildQuery(filters)}`, { accessToken, raw: true }),

  search: (accessToken: string, q: string, limit = 10): Promise<DocumentSearchResult[]> =>
    request<DocumentSearchResult[]>(`/v1/documents/search${buildQuery({ q, limit })}`, { accessToken }),

  getById: (accessToken: string, id: string): Promise<DocumentDetail> => request<DocumentDetail>(`/v1/documents/${id}`, { accessToken }),

  create: (accessToken: string, payload: CreateDocumentPayload): Promise<DocumentDetail> => {
    const formData = new FormData();
    formData.set('file', payload.file);
    formData.set('title', payload.title);
    formData.set('document_type', payload.document_type);
    formData.set('version', payload.version);
    if (payload.asset_type) formData.set('asset_type', payload.asset_type);
    if (payload.manufacturer) formData.set('manufacturer', payload.manufacturer);
    if (payload.model) formData.set('model', payload.model);
    if (payload.previous_version_id) formData.set('previous_version_id', payload.previous_version_id);

    return request<DocumentDetail>('/v1/documents', { method: 'POST', accessToken, body: formData });
  },

  // The download endpoint requires a Bearer token, so a plain <a href> can't hit it —
  // fetch it authenticated (following the 302 to the presigned S3 URL) and save the
  // resulting blob client-side instead.
  download: async (accessToken: string, id: string, filename: string): Promise<void> => {
    const res = await fetch(`${API_BASE_URL}/v1/documents/${id}/download`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new ApiError('Failed to download document', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
