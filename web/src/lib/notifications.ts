import type { NotificationEntityType, NotificationType } from '@/types/notification';

export const NOTIFICATION_TYPE_ICON: Record<NotificationType, string> = {
  case_assigned: '📋',
  work_order_assigned: '🔧',
  sla_breach: '⏰',
  defect_reported: '⚠️',
  inspection_result: '✅',
  certification_expiry: '🎓',
  low_stock: '📦',
  system: 'ℹ️',
};

/** Maps a notification's entity to the page a click should navigate to. */
export function notificationEntityHref(entityType: NotificationEntityType | null, entityId: string | null): string | null {
  if (!entityType || !entityId) return null;
  switch (entityType) {
    case 'case':
      return `/cases/${entityId}`;
    case 'work_order':
      return `/work-orders/${entityId}`;
    case 'defect':
      return `/defects/${entityId}`;
    case 'technician':
      return `/technicians/${entityId}`;
    case 'part':
      return '/inventory';
    default:
      return null;
  }
}

export function timeAgo(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMinutes = Math.round(diffMs / 60000);
  if (diffMinutes < 1) return 'just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}
