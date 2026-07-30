export type NotificationType =
  | 'case_assigned'
  | 'work_order_assigned'
  | 'sla_breach'
  | 'defect_reported'
  | 'inspection_result'
  | 'certification_expiry'
  | 'low_stock'
  | 'system';

export type NotificationEntityType = 'case' | 'work_order' | 'defect' | 'technician' | 'part';

export interface Notification {
  id: string;
  organization_id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  entity_type: NotificationEntityType | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NotificationListResponse {
  data: Notification[];
  pagination: Pagination;
  unread_count: number;
}

export interface NotificationListFilters {
  read?: boolean;
  type?: NotificationType;
  page?: number;
  limit?: number;
}
