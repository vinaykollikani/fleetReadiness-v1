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
export type NotificationChannel = 'in_app' | 'email' | 'sms';

export interface Notification {
  id: string;
  organization_id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  channel: NotificationChannel;
  entity_type: NotificationEntityType | null;
  entity_id: string | null;
  read_at: Date | string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateNotificationInput {
  organizationId: string;
  userId: string;
  title: string;
  body?: string;
  type: NotificationType;
  entityType?: NotificationEntityType;
  entityId?: string;
  /**
   * Optional context used only to render a richer email. None of it is persisted —
   * the notification row keeps its existing shape — and every field is optional so
   * callers that don't set it fall back to a generic email built from title/body.
   */
  priority?: string;
  slaDueAt?: Date | string | null;
  lowStock?: {
    partName: string;
    partNumber?: string | null;
    quantityAvailable: number;
    reorderThreshold: number;
  };
}

export interface ListNotificationsParams {
  organizationId: string;
  userId: string;
  read?: boolean;
  type?: NotificationType;
  page?: number;
  limit?: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
