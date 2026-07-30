export type DefectSeverity = 'critical' | 'high' | 'medium' | 'low';
export type DefectStatus = 'open' | 'merged' | 'closed';

export interface SeverityDisplay {
  code: DefectSeverity;
  color: string;
}

export interface ReporterSummary {
  id: string;
  first_name: string;
  last_name: string;
  email?: string;
}

export interface AssetSummary {
  id: string;
  code: string;
  name: string;
  asset_type: string;
  status: string;
}

export interface DefectListItem {
  id: string;
  organization_id: string;
  asset_id: string;
  reported_by: string | null;
  title: string;
  description: string | null;
  initial_diagnosis: string | null;
  severity: DefectSeverity;
  status: DefectStatus;
  merged_into_defect_id: string | null;
  photo_urls: string[];
  created_at: string;
  updated_at: string;
  severityDisplay: SeverityDisplay;
  reporter: ReporterSummary | null;
  asset: AssetSummary | null;
}

export interface DefectAuditEvent {
  id: string;
  action: string;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
}

export interface LinkedCaseSummary {
  id: string;
  case_number: string;
  status: string;
}

export interface DefectDetail extends DefectListItem {
  auditTrail: DefectAuditEvent[];
  case: LinkedCaseSummary | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DefectListResponse {
  data: DefectListItem[];
  pagination: Pagination;
}

export type DefectSortField = 'created_at' | 'severity' | 'status';

export interface DefectListFilters {
  page?: number;
  limit?: number;
  status?: DefectStatus;
  severity?: DefectSeverity;
  assetId?: string;
  reportedBy?: string;
  search?: string;
  sortBy?: DefectSortField;
  sortOrder?: 'asc' | 'desc';
}

export interface CreateDefectPayload {
  asset_id: string;
  title: string;
  description?: string;
  severity: DefectSeverity;
  photos?: File[];
}

export interface UpdateDefectPayload {
  status?: DefectStatus;
  initial_diagnosis?: string;
  merged_into_defect_id?: string | null;
}

export interface LinkCaseResult {
  id: string;
  case: {
    id: string;
    case_number: string;
    status: string;
  };
}
