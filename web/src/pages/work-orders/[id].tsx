import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeftIcon, PhotoIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { workOrderApi } from '@/services/workOrderApi';
import { ApiError } from '@/services/api';
import Badge from '@/components/Badge';
import StatusBadge from '@/components/StatusBadge';
import WorkOrderStatusActions from '@/components/WorkOrderStatusActions';
import AuditTrail from '@/components/AuditTrail';
import PhotoGallery from '@/components/PhotoGallery';
import { CASE_PRIORITY_META } from '@/lib/cases';
import { formatDate } from '@/lib/defects';
import type { WorkOrderStatus } from '@/types/workOrder';

const MANAGER_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

export default function WorkOrderDetailPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;

  const [selectedStatus, setSelectedStatus] = useState<WorkOrderStatus | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [pendingPhotos, setPendingPhotos] = useState<File[]>([]);

  const workOrderQuery = useQuery({
    queryKey: ['work-order', id],
    queryFn: () => workOrderApi.getById(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      let photoUrls: string[] | undefined;
      if (pendingPhotos.length > 0) {
        const result = await workOrderApi.uploadPhotos(accessToken as string, id as string, pendingPhotos);
        photoUrls = [...(workOrderQuery.data?.photo_urls ?? []), ...result.photo_urls];
      }
      return workOrderApi.update(accessToken as string, id as string, {
        status: selectedStatus ?? undefined,
        notes: notesDraft || undefined,
        photo_urls: photoUrls,
      });
    },
    onSuccess: () => {
      toast.success('Work order updated');
      setSelectedStatus(null);
      setNotesDraft('');
      setPendingPhotos([]);
      queryClient.invalidateQueries({ queryKey: ['work-order', id] });
      queryClient.invalidateQueries({ queryKey: ['work-orders'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update the work order');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const data = workOrderQuery.data;
  const isManager = user?.roles.some((role) => MANAGER_ROLES.includes(role)) ?? false;
  const isAssignedTechnician = Boolean(data?.assignee?.email && data.assignee.email === user?.email);
  const canUpdate = isManager || isAssignedTechnician;
  const hasPendingChanges = Boolean(selectedStatus || notesDraft || pendingPhotos.length > 0);

  const totalPartsCost = data?.parts_used.reduce((sum, part) => sum + part.quantity * part.unit_cost, 0) ?? 0;

  return (
    <>
      <Head>
        <title>{data ? `${data.work_order_number} · Fleet Readiness` : 'Work Order · Fleet Readiness'}</title>
      </Head>
      <div className="mx-auto max-w-6xl">
        <Link href="/work-orders" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 mb-4">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Work Orders
        </Link>

        {workOrderQuery.isLoading && (
          <div className="space-y-4">
            <div className="h-8 w-1/2 bg-gray-100 rounded animate-pulse" />
            <div className="h-40 bg-gray-100 rounded animate-pulse" />
          </div>
        )}

        {workOrderQuery.isError && !workOrderQuery.isLoading && (
          <div className="bg-white rounded-lg shadow border border-gray-200 p-6 text-center">
            <p className="text-sm text-gray-600 mb-3">Failed to load this work order, retry</p>
            <button
              type="button"
              onClick={() => workOrderQuery.refetch()}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {data && (
          <>
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <h1 className="text-2xl font-bold text-gray-900">{data.work_order_number}</h1>
              <StatusBadge variant="workOrder" status={data.status} size="lg" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <div className="lg:col-span-3 space-y-6">
                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h2 className="text-lg font-bold text-gray-900 mb-2">{data.title ?? data.work_order_number}</h2>
                  <p className="text-gray-700 whitespace-pre-wrap mb-4">{data.description || '—'}</p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-gray-500">Asset</dt>
                      <dd>
                        {data.asset ? (
                          <Link href={`/assets/${data.asset.id}`} className="font-medium text-blue-600 hover:text-blue-700">
                            {data.asset.code} — {data.asset.name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Case</dt>
                      <dd>
                        {data.case ? (
                          <Link href={`/cases/${data.case.id}`} className="font-medium text-blue-600 hover:text-blue-700">
                            {data.case.case_number}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Assigned to</dt>
                      <dd className="text-gray-900">{data.assignee ? `${data.assignee.first_name} ${data.assignee.last_name}` : 'Unassigned'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Priority</dt>
                      <dd>
                        <Badge className={CASE_PRIORITY_META[data.priority].badge}>{CASE_PRIORITY_META[data.priority].label}</Badge>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Started at</dt>
                      <dd className="text-gray-900">{data.started_at ? formatDate(data.started_at) : '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Completed at</dt>
                      <dd className="text-gray-900">{data.completed_at ? formatDate(data.completed_at) : '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Estimated hours</dt>
                      <dd className="text-gray-900">{data.estimated_hours ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Actual hours</dt>
                      <dd className="text-gray-900">{data.actual_hours ?? '—'}</dd>
                    </div>
                  </dl>
                </div>

                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Parts Used</h3>
                  {data.parts_used.length === 0 ? (
                    <p className="text-sm text-gray-500">No parts recorded yet</p>
                  ) : (
                    <>
                      <table className="min-w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs font-medium text-gray-500 uppercase">
                            <th className="py-2 pr-4">Part Name</th>
                            <th className="py-2 pr-4">Qty</th>
                            <th className="py-2 pr-4">Unit Cost</th>
                            <th className="py-2 pr-4">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {data.parts_used.map((part, index) => (
                            <tr key={`${part.part_id}-${index}`}>
                              <td className="py-2 pr-4 text-gray-900">{part.name}</td>
                              <td className="py-2 pr-4 text-gray-700">{part.quantity}</td>
                              <td className="py-2 pr-4 text-gray-700">${part.unit_cost.toFixed(2)}</td>
                              <td className="py-2 pr-4 text-gray-900">${(part.quantity * part.unit_cost).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mt-2 text-right text-sm font-semibold text-gray-900">Total: ${totalPartsCost.toFixed(2)}</p>
                    </>
                  )}
                </div>

                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  {data.photo_urls.length > 0 ? <PhotoGallery photoUrls={data.photo_urls} /> : (
                    <>
                      <h3 className="text-sm font-semibold text-gray-900 mb-2">Photos</h3>
                      <p className="text-sm text-gray-500">No photos attached</p>
                    </>
                  )}
                </div>

                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Notes</h3>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{data.notes || 'No notes yet.'}</p>
                </div>

                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Audit Trail</h3>
                  <AuditTrail events={data.auditTrail} limit={10} />
                </div>
              </div>

              <div className="lg:col-span-2 space-y-6">
                {canUpdate && (
                  <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Update Work Order</h3>

                    <WorkOrderStatusActions status={data.status} selected={selectedStatus} onSelect={setSelectedStatus} />

                    <div className="mt-4">
                      <label htmlFor="wo-notes" className="block text-sm font-medium text-gray-700 mb-1">
                        Notes
                      </label>
                      <textarea
                        id="wo-notes"
                        rows={3}
                        value={notesDraft}
                        onChange={(event) => setNotesDraft(event.target.value)}
                        placeholder="Add notes…"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div className="mt-4">
                      <p className="block text-sm font-medium text-gray-700 mb-2">Photos</p>
                      <div
                        onClick={() => document.getElementById('wo-photo-input')?.click()}
                        className="flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 px-4 py-6 cursor-pointer text-center hover:bg-gray-50"
                      >
                        <PhotoIcon className="h-6 w-6 text-gray-400" />
                        <p className="text-xs text-gray-500">{pendingPhotos.length > 0 ? `${pendingPhotos.length} photo(s) selected` : 'Click to attach photos'}</p>
                        <input
                          id="wo-photo-input"
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(event) => {
                            if (event.target.files?.length) setPendingPhotos(Array.from(event.target.files));
                            event.target.value = '';
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!hasPendingChanges || updateMutation.isPending}
                      onClick={() => updateMutation.mutate()}
                      className="mt-4 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-4 py-2 rounded-lg font-medium transition text-sm"
                    >
                      {updateMutation.isPending ? 'Saving…' : 'Save Update'}
                    </button>
                  </div>
                )}

                {data.case && (
                  <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Case Context</h3>
                    <p className="text-sm text-gray-700">{data.case.case_number}</p>
                    {data.case.status && <p className="text-sm text-gray-500">{data.case.status}</p>}
                    <Link href={`/cases/${data.case.id}`} className="mt-2 inline-block text-sm text-blue-600 hover:text-blue-700">
                      View case →
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
