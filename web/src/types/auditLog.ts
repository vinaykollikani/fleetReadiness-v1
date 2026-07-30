export type AuditEntityType = 'asset' | 'defect' | 'case' | 'work_order' | 'technician' | 'part' | 'document';

export interface AuditLogEntry {
  id: string;
  organization_id: string;
  user_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
  created_by_name: string | null;
  created_by_email: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AuditLogListResponse {
  data: AuditLogEntry[];
  pagination: Pagination;
}

export interface AuditLogListFilters {
  page?: number;
  limit?: number;
  entity_type?: string;
  entity_id?: string;
  user_id?: string;
  action?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
}

export interface AuditLogExportFilters {
  entity_type?: string;
  date_from: string;
  date_to: string;
}
