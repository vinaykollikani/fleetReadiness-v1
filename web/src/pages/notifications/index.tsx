import { useMemo, useState } from 'react';
import Head from 'next/head';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { notificationApi } from '@/services/notificationApi';
import { ApiError } from '@/services/api';
import NotificationItem from '@/components/NotificationItem';
import type { NotificationType } from '@/types/notification';

type FilterTab = 'all' | 'unread' | 'cases' | 'work_orders' | 'alerts';

const TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'cases', label: 'Cases' },
  { key: 'work_orders', label: 'Work Orders' },
  { key: 'alerts', label: 'Alerts' },
];

// Types that aren't a direct case/work-order assignment roll up into the "Alerts" tab.
const ALERT_TYPES: NotificationType[] = ['sla_breach', 'defect_reported', 'inspection_result', 'certification_expiry', 'low_stock', 'system'];

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const { isAuthenticated, accessToken } = useRequireAuth();
  const [tab, setTab] = useState<FilterTab>('all');

  const queryFilters = useMemo(() => {
    if (tab === 'unread') return { read: false, limit: 50 };
    if (tab === 'cases') return { type: 'case_assigned' as NotificationType, limit: 50 };
    if (tab === 'work_orders') return { type: 'work_order_assigned' as NotificationType, limit: 50 };
    return { limit: 50 };
  }, [tab]);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', tab, queryFilters],
    queryFn: () => notificationApi.list(accessToken as string, queryFilters),
    enabled: Boolean(accessToken),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationApi.markRead(accessToken as string, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Failed to mark notification as read'),
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationApi.markAllRead(accessToken as string),
    onSuccess: () => {
      toast.success('All notifications marked as read');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Failed to mark all as read'),
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const notifications = notificationsQuery.data?.data ?? [];
  // The backend's `type` filter only accepts one value, so "Alerts" (a group of
  // several types) is filtered client-side from the unfiltered list.
  const visible = tab === 'alerts' ? notifications.filter((n) => ALERT_TYPES.includes(n.type)) : notifications;
  const unreadCount = notificationsQuery.data?.unread_count ?? 0;

  return (
    <>
      <Head>
        <title>Notifications · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={markAllReadMutation.isPending}
              onClick={() => markAllReadMutation.mutate()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              {markAllReadMutation.isPending ? 'Marking…' : 'Mark all read'}
            </button>
          )}
        </div>

        <div className="mb-6 flex gap-6 border-b border-gray-200">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`border-b-2 px-1 pb-3 text-sm font-medium transition ${
                tab === item.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {notificationsQuery.isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        )}

        {notificationsQuery.isError && !notificationsQuery.isLoading && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="mb-3 text-sm text-gray-600">Failed to load notifications, retry</p>
            <button
              type="button"
              onClick={() => notificationsQuery.refetch()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {!notificationsQuery.isLoading && !notificationsQuery.isError && visible.length === 0 && (
          <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500 shadow">No notifications here</div>
        )}

        {!notificationsQuery.isLoading && visible.length > 0 && (
          <div className="space-y-3">
            {visible.map((notification) => (
              <NotificationItem key={notification.id} notification={notification} onRead={(id) => markReadMutation.mutate(id)} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
