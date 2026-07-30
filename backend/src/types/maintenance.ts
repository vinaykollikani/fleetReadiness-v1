export type CasePriority = 'critical' | 'high' | 'medium' | 'low';
export type CaseStatus = 'open' | 'assigned' | 'in_progress' | 'inspection' | 'completed' | 'archived' | 'on_hold' | 'cancelled';

export type SlaColor = 'green' | 'yellow' | 'red';
export type SlaLabel = 'On Track' | 'Due Soon' | 'Overdue Soon' | 'Overdue';

export interface SlaStatus {
  status: SlaColor;
  label: SlaLabel;
  hoursRemaining: number;
}

export interface MaintenanceCase {
  id: string;
  organization_id: string;
  defect_id: string | null;
  asset_id: string;
  case_number: string;
  title: string | null;
  description: string | null;
  status: CaseStatus;
  priority: CasePriority;
  required_skills: string[] | null;
  assigned_technician_id: string | null;
  created_by: string | null;
  sla_due_at: Date | string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateCaseInput {
  asset_id: string;
  title: string;
  description?: string;
  priority: CasePriority;
  defect_id?: string;
}

export interface UpdateCaseInput {
  status?: CaseStatus;
  /** Technician id (maintenance_cases.assigned_technician_id), not a user id. */
  assigned_to?: string;
  priority?: CasePriority;
  title?: string;
  description?: string;
}

export type CaseSlaFilter = 'overdue' | 'due_soon' | 'on_track';

export interface ListCasesParams {
  organizationId: string;
  status?: CaseStatus;
  priority?: CasePriority;
  assetId?: string;
  assignedTo?: string;
  slaStatus?: CaseSlaFilter;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'sla_due_at' | 'priority';
  sortOrder?: 'asc' | 'desc';
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CaseStats {
  total: number;
  by_status: Record<CaseStatus, number>;
  by_priority: Record<CasePriority, number>;
  overdue: number;
  due_soon: number;
  avg_resolution_hours: number | null;
}
