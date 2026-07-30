import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { caseApi } from '@/services/caseApi';
import { ApiError } from '@/services/api';
import Badge from '@/components/Badge';
import SLABadge from '@/components/SLABadge';
import CaseStatusActions from '@/components/CaseStatusActions';
import AuditTrail from '@/components/AuditTrail';
import { CASE_PRIORITY_META, CASE_PRIORITY_OPTIONS, CASE_STATUS_META } from '@/lib/cases';
import { formatDate } from '@/lib/defects';
import { WORK_ORDER_STATUS_META } from '@/lib/workOrders';
import type { CasePriority, CaseStatus } from '@/types/case';

export default function CaseDetailPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, accessToken } = useRequireAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;

  const [priorityDraft, setPriorityDraft] = useState<CasePriority | null>(null);

  const caseQuery = useQuery({
    queryKey: ['case', id],
    queryFn: () => caseApi.getById(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { status?: CaseStatus; assigned_to?: string; priority?: CasePriority }) =>
      caseApi.update(accessToken as string, id as string, payload),
    onSuccess: () => {
      toast.success('Case updated');
      setPriorityDraft(null);
      queryClient.invalidateQueries({ queryKey: ['case', id] });
      queryClient.invalidateQueries({ queryKey: ['cases'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update the case');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const data = caseQuery.data;

  return (
    <>
      <Head>
        <title>{data ? `${data.case_number} · Fleet Readiness` : 'Case · Fleet Readiness'}</title>
      </Head>
      <div className="mx-auto max-w-6xl">
        <Link href="/cases" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 mb-4">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Cases
        </Link>

        {caseQuery.isLoading && (
          <div className="space-y-4">
            <div className="h-8 w-1/2 bg-gray-100 rounded animate-pulse" />
            <div className="h-40 bg-gray-100 rounded animate-pulse" />
          </div>
        )}

        {caseQuery.isError && !caseQuery.isLoading && (
          <div className="bg-white rounded-lg shadow border border-gray-200 p-6 text-center">
            <p className="text-sm text-gray-600 mb-3">Failed to load this case, retry</p>
            <button
              type="button"
              onClick={() => caseQuery.refetch()}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {data && (
          <>
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <h1 className="text-2xl font-bold text-gray-900">{data.case_number}</h1>
              <Badge size="lg" className={CASE_PRIORITY_META[data.priority].badge}>
                {CASE_PRIORITY_META[data.priority].label}
              </Badge>
              <Badge size="lg" className={CASE_STATUS_META[data.status].badge}>
                {CASE_STATUS_META[data.status].label}
              </Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <div className="lg:col-span-3 space-y-6">
                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h2 className="text-lg font-bold text-gray-900 mb-2">{data.title ?? data.case_number}</h2>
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
                      <dt className="text-gray-500">Created by</dt>
                      <dd className="text-gray-900">
                        {data.createdBy ? `${data.createdBy.first_name} ${data.createdBy.last_name}` : 'Unknown'} on {formatDate(data.created_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Assigned to</dt>
                      <dd className="text-gray-900">{data.assignee ? `${data.assignee.first_name} ${data.assignee.last_name}` : 'Unassigned'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">SLA Deadline</dt>
                      <dd>{data.sla_due_at ? <SLABadge slaDueAt={data.sla_due_at} slaStatus={data.sla_status} /> : '—'}</dd>
                    </div>
                  </dl>
                </div>

                {data.defect && (
                  <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Reported from Defect</h3>
                    <div className="flex items-center justify-between">
                      <p className="text-gray-900">{data.defect.title}</p>
                      <Badge className="bg-orange-100 text-orange-800">{data.defect.severity}</Badge>
                    </div>
                    <Link href={`/defects/${data.defect.id}`} className="mt-2 inline-block text-sm text-blue-600 hover:text-blue-700">
                      View defect →
                    </Link>
                  </div>
                )}

                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-900">Work Orders</h3>
                    {/* Only while work is still schedulable — a completed or cancelled
                        case shouldn't accrue new work orders. */}
                    {['assigned', 'in_progress'].includes(data.status) && (
                      <Link
                        href={`/work-orders/new?caseId=${data.id}`}
                        className="text-sm px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium"
                      >
                        Create Work Order
                      </Link>
                    )}
                  </div>
                  {data.workOrders.length === 0 ? (
                    <p className="text-sm text-gray-500">No work orders yet.</p>
                  ) : (
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead>
                        <tr className="text-left text-xs font-medium text-gray-500 uppercase">
                          <th className="py-2 pr-4">WO #</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Started</th>
                          <th className="py-2 pr-4">Completed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {data.workOrders.map((workOrder) => (
                          <tr
                            key={workOrder.id}
                            className="cursor-pointer hover:bg-gray-50"
                            onClick={() => router.push(`/work-orders/${workOrder.id}`)}
                          >
                            <td className="py-2 pr-4 font-medium text-gray-900">{workOrder.work_order_number}</td>
                            <td className="py-2 pr-4">
                              <Badge className={WORK_ORDER_STATUS_META[workOrder.status as keyof typeof WORK_ORDER_STATUS_META]?.badge ?? 'bg-gray-100 text-gray-600'}>
                                {WORK_ORDER_STATUS_META[workOrder.status as keyof typeof WORK_ORDER_STATUS_META]?.label ?? workOrder.status}
                              </Badge>
                            </td>
                            <td className="py-2 pr-4 text-gray-500">{workOrder.started_at ? formatDate(workOrder.started_at) : '—'}</td>
                            <td className="py-2 pr-4 text-gray-500">{workOrder.completed_at ? formatDate(workOrder.completed_at) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Audit Trail</h3>
                  <AuditTrail events={data.auditTrail} limit={10} />
                </div>
              </div>

              <div className="lg:col-span-2 space-y-6">
                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Update Status</h3>
                  <div className="mb-4">
                    <Badge size="lg" className={CASE_STATUS_META[data.status].badge}>
                      {CASE_STATUS_META[data.status].label}
                    </Badge>
                  </div>
                  <CaseStatusActions
                    accessToken={accessToken}
                    status={data.status}
                    currentAssigneeId={data.assigned_technician_id}
                    isSubmitting={updateMutation.isPending}
                    onUpdate={({ status, assignedTo }) => updateMutation.mutate({ status, assigned_to: assignedTo })}
                  />
                </div>

                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Priority</h3>
                  <div className="mb-3">
                    <Badge className={CASE_PRIORITY_META[data.priority].badge}>{CASE_PRIORITY_META[data.priority].label}</Badge>
                  </div>
                  <select
                    value={priorityDraft ?? data.priority}
                    onChange={(event) => setPriorityDraft(event.target.value as CasePriority)}
                    className="w-full mb-3 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {CASE_PRIORITY_OPTIONS.map((priority) => (
                      <option key={priority} value={priority}>
                        {CASE_PRIORITY_META[priority].label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!priorityDraft || priorityDraft === data.priority || updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ priority: priorityDraft ?? undefined })}
                    className="w-full px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg text-sm font-medium"
                  >
                    {updateMutation.isPending ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
