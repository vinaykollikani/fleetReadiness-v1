export type WorkOrderStatus = 'assigned' | 'acknowledged' | 'in_progress' | 'paused' | 'completed' | 'cancelled';
export type WorkOrderPriority = 'critical' | 'high' | 'medium' | 'low';

export interface PartUsed {
  part_id: string;
  name: string;
  quantity: number;
  unit_cost: number;
}

export interface WorkOrderAssetSummary {
  id: string;
  code: string;
  name: string;
  asset_type?: string;
  manufacturer?: string;
}

export interface WorkOrderAssigneeSummary {
  id: string;
  first_name: string;
  last_name: string;
  email?: string;
}

export interface WorkOrderCaseSummary {
  id: string;
  case_number: string;
  status?: string;
  sla_due_at?: string | null;
}

export interface WorkOrderListItem {
  id: string;
  organization_id: string;
  work_order_number: string;
  maintenance_case_id: string;
  asset_id: string;
  technician_id: string | null;
  status: WorkOrderStatus;
  title: string | null;
  description: string | null;
  priority: WorkOrderPriority;
  estimated_duration_minutes: number | null;
  actual_duration_minutes: number | null;
  estimated_hours: number | null;
  actual_hours: number | null;
  parts_used: PartUsed[];
  notes: string | null;
  photo_urls: string[];
  acknowledged_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  assignee: WorkOrderAssigneeSummary | null;
  asset: WorkOrderAssetSummary | null;
  case: WorkOrderCaseSummary | null;
}

export interface WorkOrderAuditEvent {
  id: string;
  action: string;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
}

export interface WorkOrderDetail extends WorkOrderListItem {
  auditTrail: WorkOrderAuditEvent[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface WorkOrderListResponse {
  data: WorkOrderListItem[];
  pagination: Pagination;
}

export interface WorkOrderListFilters {
  page?: number;
  limit?: number;
  status?: WorkOrderStatus;
  assignedTo?: string;
  assetId?: string;
  caseId?: string;
  myOrders?: boolean;
  search?: string;
  sortBy?: 'created_at' | 'status';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateWorkOrderPayload {
  case_id: string;
  title: string;
  description?: string;
  priority: WorkOrderPriority;
  assigned_to?: string;
  estimated_hours?: number;
}

export interface UpdateWorkOrderPayload {
  status?: WorkOrderStatus;
  notes?: string;
  parts_used?: PartUsed[];
  photo_urls?: string[];
  estimated_hours?: number;
  assigned_to?: string;
  priority?: WorkOrderPriority;
}

export interface WorkOrderStats {
  total: number;
  by_status: Record<WorkOrderStatus, number>;
  avg_completion_hours: number | null;
  completed_this_week: number;
  my_open_orders: number;
}
