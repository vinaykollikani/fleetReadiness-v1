import { useEffect, useState, type FormEvent } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { caseApi } from '@/services/caseApi';
import { workOrderApi } from '@/services/workOrderApi';
import { ApiError } from '@/services/api';
import Badge from '@/components/Badge';
import TechnicianSelector from '@/components/TechnicianSelector';
import { CASE_PRIORITY_META } from '@/lib/cases';
import { WORK_ORDER_PRIORITY_OPTIONS } from '@/lib/workOrders';
import type { WorkOrderPriority } from '@/types/workOrder';

// Mirrors the backend's CREATE_ROLES on POST /api/v1/work-orders.
const CREATE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

export default function NewWorkOrderPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const caseId = typeof router.query.caseId === 'string' ? router.query.caseId : undefined;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<WorkOrderPriority>('medium');
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [estimatedHours, setEstimatedHours] = useState('');
  const [prefilled, setPrefilled] = useState(false);

  const caseQuery = useQuery({
    queryKey: ['case', caseId],
    queryFn: () => caseApi.getById(accessToken as string, caseId as string),
    enabled: Boolean(accessToken && caseId),
  });

  // Seed the form from the parent case once, then leave the user's edits alone.
  useEffect(() => {
    if (prefilled || !caseQuery.data) return;
    setTitle(caseQuery.data.title ?? caseQuery.data.case_number ?? '');
    setDescription(caseQuery.data.description ?? '');
    setPriority(caseQuery.data.priority as WorkOrderPriority);
    setPrefilled(true);
  }, [caseQuery.data, prefilled]);

  const createMutation = useMutation({
    mutationFn: () =>
      workOrderApi.create(accessToken as string, {
        case_id: caseId as string,
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        assigned_to: assignedTo || undefined,
        estimated_hours: estimatedHours ? Number(estimatedHours) : undefined,
      }),
    onSuccess: (workOrder) => {
      toast.success(`Work order ${workOrder.work_order_number ?? ''} created`.trim());
      router.push(`/work-orders/${workOrder.id}`);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to create the work order. Please try again.');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canCreate = user?.roles.some((role) => CREATE_ROLES.includes(role)) ?? false;
  const backHref = caseId ? `/cases/${caseId}` : '/work-orders';

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !caseId) return;
    createMutation.mutate();
  };

  return (
    <>
      <Head>
        <title>New Work Order · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-3xl">
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700">
          <ArrowLeftIcon className="h-4 w-4" />
          {caseId ? 'Back to Case' : 'Back to Work Orders'}
        </Link>
        <h1 className="mb-6 mt-2 text-2xl font-bold text-gray-900">New Work Order</h1>

        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
          {!canCreate ? (
            <p className="text-sm text-gray-600">Your role does not have permission to create work orders.</p>
          ) : !caseId ? (
            // A work order always belongs to a case, so there's no standalone create flow.
            <div>
              <p className="text-sm text-gray-600">
                Work orders are created from a maintenance case. Open the case you want to schedule work for and use
                &ldquo;Create Work Order&rdquo; there.
              </p>
              <Link href="/cases" className="mt-4 inline-block text-sm font-medium text-blue-600 hover:text-blue-700">
                Browse cases →
              </Link>
            </div>
          ) : caseQuery.isLoading ? (
            <div className="space-y-4">
              <div className="h-16 animate-pulse rounded bg-gray-100" />
              <div className="h-10 animate-pulse rounded bg-gray-100" />
              <div className="h-24 animate-pulse rounded bg-gray-100" />
            </div>
          ) : caseQuery.isError ? (
            <div className="text-center">
              <p className="mb-3 text-sm text-gray-600">Failed to load the case, retry</p>
              <button
                type="button"
                onClick={() => caseQuery.refetch()}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Retry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              {/* The parent case is fixed by the caseId param — shown for confirmation, not editable. */}
              <div className="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
                <p className="text-xs font-medium uppercase text-gray-500">Case</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-medium text-gray-900">{caseQuery.data?.case_number}</span>
                  {caseQuery.data?.asset && (
                    <span className="text-sm text-gray-600">
                      {caseQuery.data.asset.code} — {caseQuery.data.asset.name}
                    </span>
                  )}
                  {caseQuery.data?.priority && (
                    <Badge className={CASE_PRIORITY_META[caseQuery.data.priority].badge}>
                      {CASE_PRIORITY_META[caseQuery.data.priority].label}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="mb-5">
                <label htmlFor="title" className="mb-1 block text-sm font-medium text-gray-700">
                  Title <span className="text-status-down">*</span>
                </label>
                <input
                  id="title"
                  type="text"
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Replace drone battery pack"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="mb-5">
                <label htmlFor="description" className="mb-1 block text-sm font-medium text-gray-700">
                  Description
                </label>
                <textarea
                  id="description"
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Repair steps, parts required, safety notes…"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <fieldset className="mb-5">
                <legend className="mb-2 block text-sm font-medium text-gray-700">
                  Priority <span className="text-status-down">*</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {WORK_ORDER_PRIORITY_OPTIONS.map((option) => (
                    <label
                      key={option}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-sm transition ${
                        priority === option ? 'border-blue-600 bg-blue-50 font-medium text-blue-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="priority"
                        value={option}
                        checked={priority === option}
                        onChange={() => setPriority(option as WorkOrderPriority)}
                        className="sr-only"
                      />
                      {CASE_PRIORITY_META[option].label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="mb-5">
                <label className="mb-1 block text-sm font-medium text-gray-700">Assign to Technician</label>
                <TechnicianSelector
                  accessToken={accessToken}
                  value={assignedTo}
                  onChange={(technicianId) => setAssignedTo(technicianId)}
                />
                <p className="mt-1 text-xs text-gray-500">Optional — you can assign this later.</p>
              </div>

              <div className="mb-6">
                <label htmlFor="estimatedHours" className="mb-1 block text-sm font-medium text-gray-700">
                  Estimated Hours
                </label>
                <input
                  id="estimatedHours"
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={estimatedHours}
                  onChange={(event) => setEstimatedHours(event.target.value)}
                  placeholder="e.g. 2.5"
                  className="w-full max-w-[200px] rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={createMutation.isPending || !title.trim()}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
                >
                  {createMutation.isPending ? 'Creating…' : 'Create Work Order'}
                </button>
                <button
                  type="button"
                  onClick={() => router.push(backHref)}
                  className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
