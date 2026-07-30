export type CasePriority = 'critical' | 'high' | 'medium' | 'low';
export type CaseStatus = 'open' | 'assigned' | 'in_progress' | 'inspection' | 'completed' | 'archived' | 'on_hold' | 'cancelled';
export type SlaColor = 'green' | 'yellow' | 'red';

export interface SlaStatus {
  status: SlaColor;
  label: string;
  hoursRemaining: number;
}

export interface CaseAssetSummary {
  id: string;
  code: string;
  name: string;
  asset_type?: string;
  status?: string;
}

export interface CaseAssigneeSummary {
  id: string;
  first_name: string;
  last_name: string;
  email?: string;
}

export interface CaseListItem {
  id: string;
  organization_id: string;
  case_number: string;
  title: string | null;
  description: string | null;
  status: CaseStatus;
  priority: CasePriority;
  asset_id: string;
  defect_id: string | null;
  assigned_technician_id: string | null;
  created_by: string | null;
  sla_due_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  sla_status: SlaStatus;
  asset: CaseAssetSummary | null;
  assignee: CaseAssigneeSummary | null;
}

export interface CaseAuditEvent {
  id: string;
  action: string;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
}

export interface CaseWorkOrderSummary {
  id: string;
  work_order_number: string;
  status: string;
  technician_id: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface LinkedDefectSummary {
  id: string;
  title: string;
  severity: string;
  status: string;
}

export interface CaseDetail extends CaseListItem {
  createdBy: { id: string; first_name: string; last_name: string } | null;
  defect: LinkedDefectSummary | null;
  workOrders: CaseWorkOrderSummary[];
  auditTrail: CaseAuditEvent[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CaseListResponse {
  data: CaseListItem[];
  pagination: Pagination;
}

export type CaseSlaFilter = 'overdue' | 'due_soon' | 'on_track';
export type CaseSortField = 'created_at' | 'sla_due_at' | 'priority';

export interface CaseListFilters {
  page?: number;
  limit?: number;
  status?: CaseStatus;
  priority?: CasePriority;
  assetId?: string;
  assignedTo?: string;
  slaStatus?: CaseSlaFilter;
  search?: string;
  sortBy?: CaseSortField;
  sortOrder?: 'asc' | 'desc';
}

export interface CreateCasePayload {
  asset_id: string;
  title: string;
  description?: string;
  priority: CasePriority;
  defect_id?: string;
}

export interface UpdateCasePayload {
  status?: CaseStatus;
  assigned_to?: string;
  priority?: CasePriority;
  title?: string;
  description?: string;
}

export interface CaseStats {
  total: number;
  by_status: Record<CaseStatus, number>;
  by_priority: Record<CasePriority, number>;
  overdue: number;
  due_soon: number;
  avg_resolution_hours: number | null;
}
