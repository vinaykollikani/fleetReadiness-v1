import { useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { assetApi } from '@/services/assetApi';
import { caseApi } from '@/services/caseApi';
import { workOrderApi } from '@/services/workOrderApi';
import { defectApi } from '@/services/defectApi';
import { ApiError } from '@/services/api';
import Badge from '@/components/Badge';
import ConfirmDialog from '@/components/ConfirmDialog';
import AuditTrail from '@/components/AuditTrail';
import { formatDate } from '@/lib/defects';
import { SEVERITY_META } from '@/lib/defects';
import { ASSET_STATUS_META, ASSET_STATUS_OPTIONS, ASSET_TYPE_META } from '@/lib/assets';
import { CASE_STATUS_META } from '@/lib/cases';
import { WORK_ORDER_STATUS_META } from '@/lib/workOrders';
import type { AssetStatus, AssetType } from '@/types/asset';
import type { WorkOrderStatus } from '@/types/workOrder';

const MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
const ACTIVE_WORK_ORDER_STATUSES: WorkOrderStatus[] = ['assigned', 'acknowledged', 'in_progress', 'paused'];

export default function AssetDetailPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;

  const [statusDraft, setStatusDraft] = useState<AssetStatus | null>(null);
  const [confirmRetire, setConfirmRetire] = useState(false);

  const assetQuery = useQuery({
    queryKey: ['asset', id],
    queryFn: () => assetApi.getById(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  const lifecycleQuery = useQuery({
    queryKey: ['asset', id, 'lifecycle'],
    queryFn: () => assetApi.lifecycle(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  const casesQuery = useQuery({
    queryKey: ['cases', 'by-asset', id],
    queryFn: () => caseApi.list(accessToken as string, { assetId: id, limit: 10 }),
    enabled: Boolean(accessToken && id),
  });

  // Backend only accepts a single `status` value per request, so the active-orders
  // set (assigned/acknowledged/in_progress/paused) is filtered client-side from one
  // unfiltered fetch rather than issuing four separate requests.
  const workOrdersQuery = useQuery({
    queryKey: ['work-orders', 'by-asset', id],
    queryFn: () => workOrderApi.list(accessToken as string, { assetId: id, limit: 50 }),
    enabled: Boolean(accessToken && id),
  });

  const defectsQuery = useQuery({
    queryKey: ['defects', 'by-asset', id],
    queryFn: () => defectApi.list(accessToken as string, { assetId: id, limit: 5 }),
    enabled: Boolean(accessToken && id),
  });

  const activeWorkOrders = useMemo(
    () => (workOrdersQuery.data?.data ?? []).filter((wo) => ACTIVE_WORK_ORDER_STATUSES.includes(wo.status)),
    [workOrdersQuery.data]
  );

  const updateStatusMutation = useMutation({
    mutationFn: (status: AssetStatus) => assetApi.update(accessToken as string, id as string, { status }),
    onSuccess: () => {
      toast.success('Asset status updated');
      setStatusDraft(null);
      setConfirmRetire(false);
      queryClient.invalidateQueries({ queryKey: ['asset', id] });
      queryClient.invalidateQueries({ queryKey: ['asset', id, 'lifecycle'] });
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update the asset status');
      setConfirmRetire(false);
    },
  });

  function saveStatus() {
    if (!statusDraft) return;
    if (statusDraft === 'retired') {
      setConfirmRetire(true);
      return;
    }
    updateStatusMutation.mutate(statusDraft);
  }

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canManage = user?.roles.some((role) => MANAGE_ROLES.includes(role)) ?? false;
  const data = assetQuery.data;

  return (
    <>
      <Head>
        <title>{data ? `${data.code} · Fleet Readiness` : 'Asset · Fleet Readiness'}</title>
      </Head>
      <div className="mx-auto max-w-6xl">
        <Link href="/assets" className="mb-4 inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Assets
        </Link>

        {assetQuery.isLoading && (
          <div className="space-y-4">
            <div className="h-8 w-1/2 animate-pulse rounded bg-gray-100" />
            <div className="h-40 animate-pulse rounded bg-gray-100" />
          </div>
        )}

        {assetQuery.isError && !assetQuery.isLoading && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="mb-3 text-sm text-gray-600">Failed to load this asset, retry</p>
            <button
              type="button"
              onClick={() => assetQuery.refetch()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {data && (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-mono text-2xl font-bold text-gray-900">{data.code}</h1>
                <Badge size="lg" className={ASSET_STATUS_META[data.status].badge}>
                  {ASSET_STATUS_META[data.status].label}
                </Badge>
                <span className="text-sm text-gray-400">{data.status}</span>
              </div>
              {canManage && (
                <Link
                  href={`/assets/${data.id}/edit`}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                  Edit Asset
                </Link>
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
              <div className="space-y-6 lg:col-span-3">
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h2 className="mb-4 text-lg font-bold text-gray-900">Asset Info</h2>
                  <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-gray-500">Name</dt>
                      <dd className="text-gray-900">{data.name}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Serial Number</dt>
                      <dd className="font-mono text-gray-900">{data.serial_number || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Manufacturer</dt>
                      <dd className="text-gray-900">{data.manufacturer || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Model</dt>
                      <dd className="text-gray-900">{data.model || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Asset Type</dt>
                      <dd className="text-gray-900">{ASSET_TYPE_META[data.asset_type as AssetType] ?? data.asset_type}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Location</dt>
                      <dd className="text-gray-900">{data.location_id || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Created</dt>
                      <dd className="text-gray-900">{formatDate(data.created_at)}</dd>
                    </div>
                  </dl>

                  {data.metadata && Object.keys(data.metadata).length > 0 && (
                    <div className="mt-4 border-t border-gray-100 pt-4">
                      <p className="mb-2 text-sm font-semibold text-gray-900">Metadata</p>
                      <table className="w-full text-sm">
                        <tbody className="divide-y divide-gray-100">
                          {Object.entries(data.metadata).map(([key, value]) => (
                            <tr key={key}>
                              <td className="py-1 pr-4 text-gray-500">{key}</td>
                              <td className="py-1 text-gray-900">{String(value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {data.components.length > 0 && (
                  <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                    <h3 className="mb-3 text-sm font-semibold text-gray-900">Components</h3>
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead>
                        <tr className="text-left text-xs font-medium uppercase text-gray-500">
                          <th className="py-2 pr-4">Code</th>
                          <th className="py-2 pr-4">Name</th>
                          <th className="py-2 pr-4">Type</th>
                          <th className="py-2 pr-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {data.components.map((component) => (
                          <tr key={component.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/assets/${component.id}`)}>
                            <td className="py-2 pr-4 font-mono font-medium text-gray-900">{component.code}</td>
                            <td className="py-2 pr-4 text-gray-700">{component.name}</td>
                            <td className="py-2 pr-4 text-gray-700">{ASSET_TYPE_META[component.asset_type as AssetType] ?? component.asset_type}</td>
                            <td className="py-2 pr-4">
                              <Badge className={ASSET_STATUS_META[component.status].badge}>{ASSET_STATUS_META[component.status].label}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900">Maintenance History</h3>
                  {casesQuery.isLoading && <div className="h-16 animate-pulse rounded bg-gray-100" />}
                  {!casesQuery.isLoading && (casesQuery.data?.data.length ?? 0) === 0 && <p className="text-sm text-gray-500">No maintenance cases yet.</p>}
                  {!casesQuery.isLoading && (casesQuery.data?.data.length ?? 0) > 0 && (
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead>
                        <tr className="text-left text-xs font-medium uppercase text-gray-500">
                          <th className="py-2 pr-4">Case #</th>
                          <th className="py-2 pr-4">Title</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Created</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {casesQuery.data?.data.map((item) => (
                          <tr key={item.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/cases/${item.id}`)}>
                            <td className="py-2 pr-4 font-medium text-gray-900">{item.case_number}</td>
                            <td className="max-w-xs truncate py-2 pr-4 text-gray-700">{item.title ?? '—'}</td>
                            <td className="py-2 pr-4">
                              <Badge className={CASE_STATUS_META[item.status].badge}>{CASE_STATUS_META[item.status].label}</Badge>
                            </td>
                            <td className="py-2 pr-4 text-gray-500">{formatDate(item.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <Link href={`/cases?assetId=${data.id}`} className="mt-3 inline-block text-sm text-blue-600 hover:text-blue-700">
                    View all cases for this asset →
                  </Link>
                </div>

                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900">Active Work Orders</h3>
                  {workOrdersQuery.isLoading && <div className="h-16 animate-pulse rounded bg-gray-100" />}
                  {!workOrdersQuery.isLoading && activeWorkOrders.length === 0 && <p className="text-sm text-gray-500">No active work orders.</p>}
                  {!workOrdersQuery.isLoading && activeWorkOrders.length > 0 && (
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead>
                        <tr className="text-left text-xs font-medium uppercase text-gray-500">
                          <th className="py-2 pr-4">WO #</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Assigned To</th>
                          <th className="py-2 pr-4">Started</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {activeWorkOrders.map((wo) => (
                          <tr key={wo.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/work-orders/${wo.id}`)}>
                            <td className="py-2 pr-4 font-medium text-gray-900">{wo.work_order_number}</td>
                            <td className="py-2 pr-4">
                              <Badge className={WORK_ORDER_STATUS_META[wo.status].badge}>{WORK_ORDER_STATUS_META[wo.status].label}</Badge>
                            </td>
                            <td className="py-2 pr-4 text-gray-700">{wo.assignee ? `${wo.assignee.first_name} ${wo.assignee.last_name}` : 'Unassigned'}</td>
                            <td className="py-2 pr-4 text-gray-500">{wo.started_at ? formatDate(wo.started_at) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900">Defects</h3>
                  {defectsQuery.isLoading && <div className="h-16 animate-pulse rounded bg-gray-100" />}
                  {!defectsQuery.isLoading && (defectsQuery.data?.data.length ?? 0) === 0 && <p className="text-sm text-gray-500">No defects reported.</p>}
                  {!defectsQuery.isLoading && (defectsQuery.data?.data.length ?? 0) > 0 && (
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead>
                        <tr className="text-left text-xs font-medium uppercase text-gray-500">
                          <th className="py-2 pr-4">Title</th>
                          <th className="py-2 pr-4">Severity</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {defectsQuery.data?.data.map((defect) => (
                          <tr key={defect.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/defects/${defect.id}`)}>
                            <td className="max-w-xs truncate py-2 pr-4 text-gray-900">{defect.title}</td>
                            <td className="py-2 pr-4">
                              <Badge className={SEVERITY_META[defect.severity].badge}>{SEVERITY_META[defect.severity].label}</Badge>
                            </td>
                            <td className="py-2 pr-4 text-gray-700">{defect.status}</td>
                            <td className="py-2 pr-4 text-gray-500">{formatDate(defect.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <Link href={`/defects?assetId=${data.id}`} className="mt-3 inline-block text-sm text-blue-600 hover:text-blue-700">
                    View all defects →
                  </Link>
                </div>
              </div>

              <div className="space-y-6 lg:col-span-2">
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900">Update Status</h3>
                  {canManage ? (
                    <>
                      <select
                        value={statusDraft ?? data.status}
                        onChange={(event) => setStatusDraft(event.target.value as AssetStatus)}
                        className="mb-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {ASSET_STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {ASSET_STATUS_META[status].label} ({status})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!statusDraft || statusDraft === data.status || updateStatusMutation.isPending}
                        onClick={saveStatus}
                        className="w-full rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-blue-300"
                      >
                        {updateStatusMutation.isPending ? 'Saving…' : 'Save'}
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-gray-500">Your role does not have permission to change this asset&apos;s status.</p>
                  )}
                </div>

                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900">Lifecycle</h3>
                  {lifecycleQuery.isLoading && <div className="h-24 animate-pulse rounded bg-gray-100" />}
                  {!lifecycleQuery.isLoading && (
                    <AuditTrail
                      events={(lifecycleQuery.data ?? []).map((event) => ({
                        id: event.id,
                        action: event.action,
                        created_at: event.created_at,
                        created_by_name: event.performed_by ? `${event.performed_by.first_name} ${event.performed_by.last_name}` : null,
                      }))}
                      limit={10}
                    />
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmRetire}
        title="Retire this asset?"
        message="This will mark the asset as retired. It will no longer appear in readiness metrics."
        confirmLabel="Retire Asset"
        tone="danger"
        isSubmitting={updateStatusMutation.isPending}
        onConfirm={() => updateStatusMutation.mutate('retired')}
        onCancel={() => setConfirmRetire(false)}
      />
    </>
  );
}
