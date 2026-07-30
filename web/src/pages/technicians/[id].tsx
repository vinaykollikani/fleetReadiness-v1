import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { technicianApi } from '@/services/technicianApi';
import { workOrderApi } from '@/services/workOrderApi';
import { ApiError } from '@/services/api';
import Badge from '@/components/Badge';
import ConfirmDialog from '@/components/ConfirmDialog';
import SkillsTable from '@/components/SkillsTable';
import AddSkillForm, { AddSkillFormValues } from '@/components/AddSkillForm';
import PerformanceMetrics from '@/components/PerformanceMetrics';
import { TECHNICIAN_STATUS_META, TECHNICIAN_STATUS_OPTIONS, technicianInitials } from '@/lib/technicians';
import { formatDate } from '@/lib/defects';
import type { TechnicianStatus, TechnicianSkill, UpsertSkillPayload } from '@/types/technician';

const MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
const DELETE_SKILL_ROLES = ['admin', 'maintenance_supervisor'];

type Tab = 'overview' | 'skills' | 'performance' | 'history';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'skills', label: 'Skills' },
  { key: 'performance', label: 'Performance' },
  { key: 'history', label: 'Work History' },
];

function toUpsertPayload(values: AddSkillFormValues): UpsertSkillPayload {
  return {
    skill_name: values.skill_name,
    proficiency: values.proficiency,
    certification_issuer: values.certified && values.certification_issuer ? values.certification_issuer : undefined,
    certified_at: values.certified && values.certified_at ? values.certified_at : undefined,
    certification_expires_at: values.certified && values.certification_expires_at ? values.certification_expires_at : undefined,
  };
}

export default function TechnicianDetailPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;

  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [statusDraft, setStatusDraft] = useState<TechnicianStatus | null>(null);
  const [skillFormOpen, setSkillFormOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<TechnicianSkill | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TechnicianSkill | null>(null);

  const technicianQuery = useQuery({
    queryKey: ['technician', id],
    queryFn: () => technicianApi.getById(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  const historyQuery = useQuery({
    queryKey: ['work-orders', 'history', id],
    queryFn: () => workOrderApi.list(accessToken as string, { assignedTo: id, status: 'completed', limit: 20 }),
    enabled: Boolean(accessToken && id && activeTab === 'history'),
  });

  const updateStatusMutation = useMutation({
    mutationFn: (status: TechnicianStatus) => technicianApi.update(accessToken as string, id as string, { status }),
    onSuccess: () => {
      toast.success('Status updated');
      setStatusDraft(null);
      queryClient.invalidateQueries({ queryKey: ['technician', id] });
      queryClient.invalidateQueries({ queryKey: ['technicians'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Failed to update status'),
  });

  const upsertSkillMutation = useMutation({
    mutationFn: (payload: UpsertSkillPayload) => technicianApi.upsertSkill(accessToken as string, id as string, payload),
    onSuccess: () => {
      toast.success('Skill saved');
      setSkillFormOpen(false);
      setEditingSkill(null);
      queryClient.invalidateQueries({ queryKey: ['technician', id] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Failed to save skill'),
  });

  const deleteSkillMutation = useMutation({
    mutationFn: (skillName: string) => technicianApi.deleteSkill(accessToken as string, id as string, skillName),
    onSuccess: () => {
      toast.success('Skill removed');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['technician', id] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to remove skill');
      setDeleteTarget(null);
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canManage = user?.roles.some((role) => MANAGE_ROLES.includes(role)) ?? false;
  const canDeleteSkill = user?.roles.some((role) => DELETE_SKILL_ROLES.includes(role)) ?? false;
  const data = technicianQuery.data;
  const name = data?.user ? `${data.user.first_name} ${data.user.last_name}` : 'Unknown';

  return (
    <>
      <Head>
        <title>{data ? `${name} · Fleet Readiness` : 'Technician · Fleet Readiness'}</title>
      </Head>
      <div className="mx-auto max-w-5xl">
        <Link href="/technicians" className="mb-4 inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Technicians
        </Link>

        {technicianQuery.isLoading && <div className="h-40 animate-pulse rounded-lg bg-gray-100" />}

        {technicianQuery.isError && !technicianQuery.isLoading && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="mb-3 text-sm text-gray-600">Failed to load this technician, retry</p>
            <button
              type="button"
              onClick={() => technicianQuery.refetch()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {data && (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-xl font-semibold text-white">
                  {technicianInitials(name)}
                </span>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">{name}</h1>
                  <p className="text-sm text-gray-500">{data.employee_code || 'No employee #'}</p>
                  <Badge className={TECHNICIAN_STATUS_META[data.status].badge}>{TECHNICIAN_STATUS_META[data.status].label}</Badge>
                </div>
              </div>
              {canManage && (
                <Link
                  href={`/technicians/${data.id}/edit`}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                  Edit
                </Link>
              )}
            </div>

            <div className="mb-6 flex gap-6 border-b border-gray-200">
              {TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`border-b-2 px-1 pb-3 text-sm font-medium transition ${
                    activeTab === tab.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900">Contact Info</h3>
                  <dl className="space-y-3 text-sm">
                    <div>
                      <dt className="text-gray-500">Email</dt>
                      <dd className="text-gray-900">{data.user?.email ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Phone</dt>
                      <dd className="text-gray-900">{data.user?.phone ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Location</dt>
                      <dd className="text-gray-900">{data.location?.name ?? '—'}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 border-t border-gray-100 pt-4">
                    <p className="mb-2 text-sm font-semibold text-gray-900">Current Status</p>
                    {canManage ? (
                      <div className="flex gap-2">
                        <select
                          value={statusDraft ?? data.status}
                          onChange={(event) => setStatusDraft(event.target.value as TechnicianStatus)}
                          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {TECHNICIAN_STATUS_OPTIONS.map((status) => (
                            <option key={status} value={status}>
                              {TECHNICIAN_STATUS_META[status].label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!statusDraft || statusDraft === data.status || updateStatusMutation.isPending}
                          onClick={() => statusDraft && updateStatusMutation.mutate(statusDraft)}
                          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-blue-300"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <Badge className={TECHNICIAN_STATUS_META[data.status].badge}>{TECHNICIAN_STATUS_META[data.status].label}</Badge>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900">Quick Stats</h3>
                  <dl className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-gray-500">Active Jobs</dt>
                      <dd className="text-xl font-bold text-gray-900">{data.performance?.active_orders ?? 0}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Total Completed</dt>
                      <dd className="text-xl font-bold text-gray-900">{data.performance?.total_completed ?? 0}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Avg Completion Hours</dt>
                      <dd className="text-xl font-bold text-gray-900">
                        {data.performance?.avg_completion_hours != null ? data.performance.avg_completion_hours.toFixed(1) : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-gray-500">Fix Rate</dt>
                      <dd className="text-xl font-bold text-gray-900">{data.performance ? `${data.performance.first_time_fix_rate.toFixed(1)}%` : '—'}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}

            {activeTab === 'skills' && (
              <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-900">Skills</h3>
                  {canManage && !skillFormOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSkill(null);
                        setSkillFormOpen(true);
                      }}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Add Skill
                    </button>
                  )}
                </div>

                <SkillsTable
                  skills={data.skills}
                  canEdit={canManage}
                  canDelete={canDeleteSkill}
                  onEdit={(skill) => {
                    setEditingSkill(skill);
                    setSkillFormOpen(true);
                  }}
                  onDelete={(skill) => setDeleteTarget(skill)}
                />

                {skillFormOpen && (
                  <div className="mt-4">
                    <AddSkillForm
                      initial={editingSkill ?? undefined}
                      submitting={upsertSkillMutation.isPending}
                      onCancel={() => {
                        setSkillFormOpen(false);
                        setEditingSkill(null);
                      }}
                      onSubmit={async (values) => {
                        await upsertSkillMutation.mutateAsync(toUpsertPayload(values));
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {activeTab === 'performance' && (
              <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                <PerformanceMetrics accessToken={accessToken} technicianId={data.id} />
              </div>
            )}

            {activeTab === 'history' && (
              <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                <h3 className="mb-3 text-sm font-semibold text-gray-900">Work History</h3>
                {historyQuery.isLoading && <div className="h-24 animate-pulse rounded bg-gray-100" />}
                {!historyQuery.isLoading && (historyQuery.data?.data.length ?? 0) === 0 && <p className="text-sm text-gray-500">No completed work orders yet.</p>}
                {!historyQuery.isLoading && (historyQuery.data?.data.length ?? 0) > 0 && (
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead>
                      <tr className="text-left text-xs font-medium uppercase text-gray-500">
                        <th className="py-2 pr-4">WO #</th>
                        <th className="py-2 pr-4">Asset</th>
                        <th className="py-2 pr-4">Case</th>
                        <th className="py-2 pr-4">Completed</th>
                        <th className="py-2 pr-4">Hours</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {historyQuery.data?.data.map((wo) => (
                        <tr key={wo.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/work-orders/${wo.id}`)}>
                          <td className="py-2 pr-4 font-medium text-gray-900">{wo.work_order_number}</td>
                          <td className="py-2 pr-4 text-gray-700">{wo.asset?.code ?? '—'}</td>
                          <td className="py-2 pr-4 text-gray-700">{wo.case?.case_number ?? '—'}</td>
                          <td className="py-2 pr-4 text-gray-500">{wo.completed_at ? formatDate(wo.completed_at) : '—'}</td>
                          <td className="py-2 pr-4 text-gray-700">{wo.actual_hours ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove this skill?"
        message={deleteTarget ? `This will remove "${deleteTarget.skill_name}" from this technician's profile.` : ''}
        confirmLabel="Remove Skill"
        tone="danger"
        isSubmitting={deleteSkillMutation.isPending}
        onConfirm={() => deleteTarget && deleteSkillMutation.mutate(deleteTarget.skill_name)}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
