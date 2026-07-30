import { useRouter } from 'next/router';
import { NOTIFICATION_TYPE_ICON, notificationEntityHref, timeAgo } from '@/lib/notifications';
import type { Notification } from '@/types/notification';

interface NotificationItemProps {
  notification: Notification;
  onRead: (id: string) => void;
}

export default function NotificationItem({ notification, onRead }: NotificationItemProps) {
  const router = useRouter();
  const isUnread = !notification.read_at;
  const href = notificationEntityHref(notification.entity_type, notification.entity_id);

  function handleClick() {
    if (isUnread) onRead(notification.id);
    if (href) router.push(href);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`flex w-full items-start gap-3 rounded-lg border-l-4 p-4 text-left transition ${
        isUnread ? 'border-blue-500 bg-white shadow' : 'border-transparent bg-gray-50'
      }`}
    >
      <span className="text-xl">{NOTIFICATION_TYPE_ICON[notification.type]}</span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${isUnread ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>{notification.title}</p>
        {notification.body && <p className="mt-0.5 text-sm text-gray-600">{notification.body}</p>}
      </div>
      <span className="flex-shrink-0 whitespace-nowrap text-xs text-gray-400">{timeAgo(notification.created_at)}</span>
    </button>
  );
}
