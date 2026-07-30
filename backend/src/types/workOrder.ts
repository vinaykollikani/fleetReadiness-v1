export type WorkOrderStatus = 'assigned' | 'acknowledged' | 'in_progress' | 'paused' | 'completed' | 'cancelled';
export type WorkOrderPriority = 'critical' | 'high' | 'medium' | 'low';

export interface PartUsed {
  part_id: string;
  name: string;
  quantity: number;
  unit_cost: number;
}

export interface WorkOrder {
  id: string;
  organization_id: string;
  work_order_number: string | null;
  maintenance_case_id: string;
  asset_id: string;
  technician_id: string | null;
  status: WorkOrderStatus;
  title: string | null;
  description: string | null;
  repair_procedure: string | null;
  priority: WorkOrderPriority;
  estimated_duration_minutes: number | null;
  actual_duration_minutes: number | null;
  estimated_hours: number | null;
  actual_hours: number | null;
  parts_used: PartUsed[];
  notes: string | null;
  photo_urls: string[];
  acknowledged_at: Date | string | null;
  started_at: Date | string | null;
  completed_at: Date | string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateWorkOrderInput {
  case_id: string;
  title: string;
  description?: string;
  priority: WorkOrderPriority;
  /** Technician id (work_orders.technician_id), not a user id. */
  assigned_to?: string;
  estimated_hours?: number;
}

export interface UpdateWorkOrderInput {
  status?: WorkOrderStatus;
  notes?: string;
  parts_used?: PartUsed[];
  photo_urls?: string[];
  estimated_hours?: number;
  assigned_to?: string;
  priority?: WorkOrderPriority;
}

export interface ListWorkOrdersParams {
  organizationId: string;
  status?: WorkOrderStatus;
  assignedTo?: string;
  assetId?: string;
  caseId?: string;
  myOrders?: boolean;
  requestingUserId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'status';
  sortOrder?: 'asc' | 'desc';
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface WorkOrderStats {
  total: number;
  by_status: Record<WorkOrderStatus, number>;
  avg_completion_hours: number | null;
  completed_this_week: number;
  my_open_orders: number;
}

export interface WorkOrderPhotoUpload {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}
