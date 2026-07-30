import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { assetApi } from '@/services/assetApi';
import { caseApi } from '@/services/caseApi';
import { workOrderApi } from '@/services/workOrderApi';
import { inventoryApi } from '@/services/inventoryApi';
import { notificationApi } from '@/services/notificationApi';
import { ApiError } from '@/services/api';
import StatsCard from '@/components/StatsCard';
import SLABadge from '@/components/SLABadge';
import StatusBadge from '@/components/StatusBadge';
import Badge from '@/components/Badge';
import { CASE_PRIORITY_META } from '@/lib/cases';
import { NOTIFICATION_TYPE_ICON, notificationEntityHref, timeAgo } from '@/lib/notifications';

const REFRESH_INTERVAL_MS = 30_000;

export default function DashboardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, accessToken } = useRequireAuth();
  const enabled = Boolean(accessToken);

  // active/maintenance/new/retired mirror backend/src/services/asset.service.ts's
  // READINESS_BY_STATUS mapping exactly: active->ready, maintenance & new->caution,
  // retired->down. There's no single "counts by status" endpoint, so each status is
  // its own limit=1 request read only for its pagination.total.
  const readyQuery = useQuery({
    queryKey: ['assets', 'count', 'active'],
    queryFn: () => assetApi.list(accessToken as string, { status: 'active', limit: 1 }),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
  const maintenanceQuery = useQuery({
    queryKey: ['assets', 'count', 'maintenance'],
    queryFn: () => assetApi.list(accessToken as string, { status: 'maintenance', limit: 1 }),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
  const newQuery = useQuery({
    queryKey: ['assets', 'count', 'new'],
    queryFn: () => assetApi.list(accessToken as string, { status: 'new', limit: 1 }),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
  const retiredQuery = useQuery({
    queryKey: ['assets', 'count', 'retired'],
    queryFn: () => assetApi.list(accessToken as string, { status: 'retired', limit: 1 }),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const caseStatsQuery = useQuery({
    queryKey: ['cases', 'stats'],
    queryFn: () => caseApi.getStats(accessToken as string),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const workOrderStatsQuery = useQuery({
    queryKey: ['work-orders', 'stats'],
    queryFn: () => workOrderApi.getStats(accessToken as string),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const reorderAlertsQuery = useQuery({
    queryKey: ['inventory', 'reorder-alerts'],
    queryFn: () => inventoryApi.reorderAlerts(accessToken as string),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const activeCasesQuery = useQuery({
    queryKey: ['cases', 'dashboard-active'],
    queryFn: () => caseApi.list(accessToken as string, { limit: 8, sortBy: 'sla_due_at', sortOrder: 'asc' }),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'dashboard-unread'],
    queryFn: () => notificationApi.list(accessToken as string, { read: false, limit: 5 }),
    enabled,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationApi.markAllRead(accessToken as string),
    onSuccess: () => {
      toast.success('All notifications marked read');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to mark notifications read');
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationApi.markRead(accessToken as string, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const readyTotal = readyQuery.data?.pagination.total ?? 0;
  const cautionTotal = (maintenanceQuery.data?.pagination.total ?? 0) + (newQuery.data?.pagination.total ?? 0);
  const downTotal = retiredQuery.data?.pagination.total ?? 0;
  const fleetTotal = readyTotal + cautionTotal + downTotal;
  const fleetLoading = readyQuery.isLoading || maintenanceQuery.isLoading || newQuery.isLoading || retiredQuery.isLoading;

  const pct = (count: number) => (fleetTotal === 0 ? '0%' : `${Math.round((count / fleetTotal) * 100)}%`);

  const caseStats = caseStatsQuery.data;
  const workOrderStats = workOrderStatsQuery.data;
  const activeWorkOrders = workOrderStats
    ? workOrderStats.by_status.assigned + workOrderStats.by_status.acknowledged + workOrderStats.by_status.in_progress + workOrderStats.by_status.paused
    : 0;
  const lowStockCount = reorderAlertsQuery.data?.length ?? 0;

  return (
    <>
      <Head>
        <title>Dashboard · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl space-y-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>

        {/* Row 1: Fleet Status */}
        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Fleet Readiness</h2>
          {fleetLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-20 bg-gray-100 rounded animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Link href="/assets?status=active" className="rounded-lg border border-gray-200 p-4 hover:bg-gray-50 transition">
                <div className="flex items-center gap-2 mb-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-status-ready" />
                  <span className="text-sm font-medium text-gray-600">Ready</span>
                </div>
                <p className="text-3xl font-bold text-gray-900">{readyTotal}</p>
                <p className="text-xs text-gray-500">{pct(readyTotal)} of fleet</p>
              </Link>
              <Link href="/assets?status=maintenance" className="rounded-lg border border-gray-200 p-4 hover:bg-gray-50 transition">
                <div className="flex items-center gap-2 mb-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-status-caution" />
                  <span className="text-sm font-medium text-gray-600">Caution</span>
                </div>
                <p className="text-3xl font-bold text-gray-900">{cautionTotal}</p>
                <p className="text-xs text-gray-500">{pct(cautionTotal)} of fleet</p>
              </Link>
              <Link href="/assets?status=retired" className="rounded-lg border border-gray-200 p-4 hover:bg-gray-50 transition">
                <div className="flex items-center gap-2 mb-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-status-down" />
                  <span className="text-sm font-medium text-gray-600">Down</span>
                </div>
                <p className="text-3xl font-bold text-gray-900">{downTotal}</p>
                <p className="text-xs text-gray-500">{pct(downTotal)} of fleet</p>
              </Link>
            </div>
          )}
        </div>

        {/* Row 2: KPI cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatsCard label="Cases Open" value={caseStats ? caseStats.by_status.open : '—'} href="/cases?status=open" />
          <StatsCard label="Work Orders Active" value={workOrderStats ? activeWorkOrders : '—'} href="/work-orders" />
          <StatsCard
            label="Overdue Cases"
            value={caseStats ? caseStats.overdue : '—'}
            valueClassName="text-red-600"
            href="/cases?slaStatus=overdue"
          />
          <StatsCard label="Low Stock Parts" value={reorderAlertsQuery.isLoading ? '—' : lowStockCount} valueClassName="text-amber-600" href="/inventory" />
        </div>

        {/* Row 3: Active Cases + Notifications */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200">
              <h2 className="text-sm font-semibold text-gray-900">Active Cases</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Case #</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Asset</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Priority</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {activeCasesQuery.isLoading &&
                    Array.from({ length: 5 }).map((_, index) => (
                      <tr key={index}>
                        {Array.from({ length: 5 }).map((__, cell) => (
                          <td key={cell} className="px-4 py-3">
                            <div className="h-4 bg-gray-100 rounded animate-pulse" />
                          </td>
                        ))}
                      </tr>
                    ))}

                  {!activeCasesQuery.isLoading && activeCasesQuery.data?.data.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                        No active cases
                      </td>
                    </tr>
                  )}

                  {!activeCasesQuery.isLoading &&
                    activeCasesQuery.data?.data.map((item) => (
                      <tr key={item.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/cases/${item.id}`)}>
                        <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">{item.case_number}</td>
                        <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{item.asset?.code ?? '—'}</td>
                        <td className="px-4 py-3">
                          <Badge className={CASE_PRIORITY_META[item.priority].badge}>{CASE_PRIORITY_META[item.priority].label}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge variant="case" status={item.status} />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <SLABadge slaDueAt={item.sla_due_at} slaStatus={item.sla_status} />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-gray-200">
              <Link href="/cases" className="text-sm text-blue-600 hover:text-blue-700">
                View all cases →
              </Link>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">Recent Notifications</h2>
              {(notificationsQuery.data?.data.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => markAllReadMutation.mutate()}
                  disabled={markAllReadMutation.isPending}
                  className="text-xs text-blue-600 hover:text-blue-700"
                >
                  Mark all read
                </button>
              )}
            </div>
            <ul className="divide-y divide-gray-100">
              {notificationsQuery.isLoading &&
                Array.from({ length: 4 }).map((_, index) => (
                  <li key={index} className="px-4 py-3">
                    <div className="h-4 bg-gray-100 rounded animate-pulse" />
                  </li>
                ))}

              {!notificationsQuery.isLoading && notificationsQuery.data?.data.length === 0 && (
                <li className="px-4 py-8 text-center text-sm text-gray-500">No unread notifications</li>
              )}

              {!notificationsQuery.isLoading &&
                notificationsQuery.data?.data.map((notification) => {
                  const href = notificationEntityHref(notification.entity_type, notification.entity_id);
                  return (
                    <li key={notification.id}>
                      <button
                        type="button"
                        onClick={() => {
                          markReadMutation.mutate(notification.id);
                          if (href) router.push(href);
                        }}
                        className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-gray-50"
                      >
                        <span className="text-lg leading-none">{NOTIFICATION_TYPE_ICON[notification.type]}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm text-gray-900 truncate">{notification.title}</span>
                          <span className="block text-xs text-gray-400">{timeAgo(notification.created_at)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ul>
            <div className="px-4 py-3 border-t border-gray-200">
              <Link href="/notifications" className="text-sm text-blue-600 hover:text-blue-700">
                View all →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
