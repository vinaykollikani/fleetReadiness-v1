import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { defectApi } from '@/services/defectApi';
import { ApiError } from '@/services/api';
import Badge from '@/components/Badge';
import PhotoGallery from '@/components/PhotoGallery';
import { SEVERITY_META, STATUS_META, ALLOWED_STATUS_TRANSITIONS, formatDate } from '@/lib/defects';
import type { DefectDetail, DefectStatus } from '@/types/defect';

const STATUS_UPDATE_ROLES = new Set(['admin', 'fleet_manager', 'maintenance_supervisor', 'technician']);
const CASE_LINK_ROLES = new Set(['admin', 'fleet_manager', 'maintenance_supervisor']);

function AssetInfoCard({ asset }: { asset: DefectDetail['asset'] }) {
  if (!asset) {
    return (
      <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
        <p className="text-sm text-gray-500">Asset information unavailable</p>
      </div>
    );
  }

  const readinessDot = asset.status === 'active' ? 'bg-status-ready' : asset.status === 'retired' ? 'bg-status-down' : 'bg-status-caution';

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
      <h3 className="text-lg font-bold text-gray-900 mb-3">Asset</h3>
      <div className="space-y-2 text-sm">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${readinessDot}`} />
          <Link href={`/assets/${asset.id}`} className="font-medium text-blue-600 hover:text-blue-700">
            {asset.code}
          </Link>
        </div>
        <p className="text-gray-900">{asset.name}</p>
        <p className="text-gray-500">{asset.asset_type}</p>
      </div>
    </div>
  );
}

function HistoryTimeline({ defect }: { defect: DefectDetail }) {
  const entries = [...defect.auditTrail].reverse();

  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-900 mb-3">Status History</h3>
      <ul className="space-y-3">
        {entries.length === 0 && <li className="text-sm text-gray-500">No history yet.</li>}
        {entries.map((event) => (
          <li key={event.id} className="text-sm text-gray-700 border-l-2 border-gray-200 pl-3">
            <span className="font-medium text-gray-900">{event.action}</span>
            <span className="text-gray-500"> · {formatDate(event.created_at)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AuditTrailSection({ defect }: { defect: DefectDetail }) {
  return (
    <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
      <h3 className="text-sm font-semibold text-gray-900 mb-3">All Changes</h3>
      <ul className="divide-y divide-gray-100 text-sm">
        {defect.auditTrail.map((event) => (
          <li key={event.id} className="py-2 flex items-center justify-between">
            <span className="text-gray-500">{formatDate(event.created_at)}</span>
            <span className="text-gray-700 capitalize">{event.action}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface StatusUpdateCardProps {
  defect: DefectDetail;
  canUpdate: boolean;
  accessToken: string;
}

function StatusUpdateCard({ defect, canUpdate, accessToken }: StatusUpdateCardProps) {
  const queryClient = useQueryClient();
  const allowedNext = ALLOWED_STATUS_TRANSITIONS[defect.status];
  const [nextStatus, setNextStatus] = useState<DefectStatus | ''>('');
  const [notes, setNotes] = useState(defect.initial_diagnosis ?? '');

  const updateMutation = useMutation({
    mutationFn: () =>
      defectApi.update(accessToken, defect.id, {
        status: nextStatus || undefined,
        initial_diagnosis: notes || undefined,
      }),
    onSuccess: () => {
      toast.success('Defect updated');
      setNextStatus('');
      queryClient.invalidateQueries({ queryKey: ['defect', defect.id] });
      queryClient.invalidateQueries({ queryKey: ['defects'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update the defect');
    },
  });

  if (!canUpdate) {
    return (
      <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Status</h3>
        <Badge className={STATUS_META[defect.status].badge}>{STATUS_META[defect.status].label}</Badge>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
      <h3 className="text-sm font-semibold text-gray-900 mb-3">Update Status</h3>
      <div className="mb-3">
        <Badge className={STATUS_META[defect.status].badge}>{STATUS_META[defect.status].label}</Badge>
      </div>

      {allowedNext.length === 0 ? (
        <p className="text-sm text-gray-500">This defect is in a final state and cannot be changed.</p>
      ) : (
        <>
          <label htmlFor="next-status" className="block text-sm font-medium text-gray-700 mb-1">
            Change status
          </label>
          <select
            id="next-status"
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value as DefectStatus | '')}
            className="w-full mb-3 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">No change</option>
            {allowedNext.map((status) => (
              <option key={status} value={status}>
                {STATUS_META[status].label}
              </option>
            ))}
          </select>

          <label htmlFor="notes" className="block text-sm font-medium text-gray-700 mb-1">
            Diagnosis / resolution notes
          </label>
          <textarea
            id="notes"
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="w-full mb-3 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <button
            type="button"
            disabled={updateMutation.isPending || (!nextStatus && notes === (defect.initial_diagnosis ?? ''))}
            onClick={() => updateMutation.mutate()}
            className="w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-4 py-2 rounded-lg font-medium transition text-sm"
          >
            {updateMutation.isPending ? 'Saving…' : 'Update'}
          </button>
        </>
      )}
    </div>
  );
}

function RelatedCaseCard({ defect, canLink, accessToken }: { defect: DefectDetail; canLink: boolean; accessToken: string }) {
  const queryClient = useQueryClient();
  const [caseIdInput, setCaseIdInput] = useState('');
  const [linking, setLinking] = useState(false);

  const linkMutation = useMutation({
    mutationFn: (caseId: string) => defectApi.linkCase(accessToken, defect.id, caseId),
    onSuccess: () => {
      toast.success('Linked to case');
      setLinking(false);
      queryClient.invalidateQueries({ queryKey: ['defect', defect.id] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to link the case');
    },
  });

  if (defect.case) {
    return (
      <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Related Case</h3>
        <p className="text-sm text-gray-700 mb-2">Linked to Maintenance Case {defect.case.case_number}</p>
        <Link href={`/cases/${defect.case.id}`} className="text-sm text-blue-600 hover:text-blue-700">
          View case →
        </Link>
      </div>
    );
  }

  if (!canLink) {
    return null;
  }

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
      <h3 className="text-sm font-semibold text-gray-900 mb-2">Related Case</h3>
      {linking ? (
        <div className="space-y-2">
          <input
            value={caseIdInput}
            onChange={(event) => setCaseIdInput(event.target.value)}
            placeholder="Existing case ID"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-gray-500">
            Case creation isn&apos;t available yet — this links an existing maintenance case by ID.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!caseIdInput || linkMutation.isPending}
              onClick={() => linkMutation.mutate(caseIdInput)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg text-sm font-medium"
            >
              {linkMutation.isPending ? 'Linking…' : 'Link'}
            </button>
            <button type="button" onClick={() => setLinking(false)} className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-800">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setLinking(true)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Create Case from This Defect
        </button>
      )}
    </div>
  );
}

export default function DefectDetailPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;

  const defectQuery = useQuery({
    queryKey: ['defect', id],
    queryFn: () => defectApi.getById(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const roles = user?.roles ?? [];
  const canUpdateStatus = roles.some((role) => STATUS_UPDATE_ROLES.has(role));
  const canLinkCase = roles.some((role) => CASE_LINK_ROLES.has(role));

  return (
    <>
      <Head>
        <title>{defectQuery.data ? `${defectQuery.data.title} · Fleet Readiness` : 'Defect · Fleet Readiness'}</title>
      </Head>
      <div className="mx-auto max-w-5xl">
          <Link href="/defects" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 mb-4">
            <ArrowLeftIcon className="h-4 w-4" />
            Back to Defects
          </Link>

          {defectQuery.isLoading && (
            <div className="space-y-4">
              <div className="h-8 w-1/2 bg-gray-100 rounded animate-pulse" />
              <div className="h-40 bg-gray-100 rounded animate-pulse" />
            </div>
          )}

          {defectQuery.isError && !defectQuery.isLoading && (
            <div className="bg-white rounded-lg shadow border border-gray-200 p-6 text-center">
              <p className="text-sm text-gray-600 mb-3">Failed to load this defect, retry</p>
              <button
                type="button"
                onClick={() => defectQuery.refetch()}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Retry
              </button>
            </div>
          )}

          {defectQuery.data && (
            <>
              <div className="flex flex-wrap items-center gap-3 mb-6">
                <h1 className="text-2xl font-bold text-gray-900">{defectQuery.data.title}</h1>
                <Badge size="lg" className={STATUS_META[defectQuery.data.status].badge}>
                  {STATUS_META[defectQuery.data.status].label}
                </Badge>
                <Badge size="lg" className={SEVERITY_META[defectQuery.data.severity].badge}>
                  {SEVERITY_META[defectQuery.data.severity].label}
                </Badge>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                <div className="lg:col-span-3 space-y-6">
                  <AssetInfoCard asset={defectQuery.data.asset} />

                  <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Description</h3>
                    <p className="text-gray-700 whitespace-pre-wrap mb-3">{defectQuery.data.description || '—'}</p>
                    <p className="text-sm text-gray-500">
                      Reported by {defectQuery.data.reporter ? `${defectQuery.data.reporter.first_name} ${defectQuery.data.reporter.last_name}` : 'Unknown'}{' '}
                      on {formatDate(defectQuery.data.created_at)}
                    </p>
                  </div>

                  <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Severity</h3>
                    <div className="flex items-center gap-2">
                      <Badge className={SEVERITY_META[defectQuery.data.severity].badge}>{SEVERITY_META[defectQuery.data.severity].label}</Badge>
                      <span className="text-sm text-gray-600">{SEVERITY_META[defectQuery.data.severity].description}</span>
                    </div>
                  </div>

                  {defectQuery.data.photo_urls.length > 0 && (
                    <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                      <PhotoGallery photoUrls={defectQuery.data.photo_urls} />
                    </div>
                  )}

                  <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                    <HistoryTimeline defect={defectQuery.data} />
                  </div>
                </div>

                <div className="lg:col-span-2 space-y-6">
                  <StatusUpdateCard defect={defectQuery.data} canUpdate={canUpdateStatus} accessToken={accessToken} />
                  <RelatedCaseCard defect={defectQuery.data} canLink={canLinkCase} accessToken={accessToken} />

                  <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                    <button
                      type="button"
                      disabled
                      title="Coming in a future release"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-400 cursor-not-allowed"
                    >
                      Download Report (PDF)
                    </button>
                  </div>

                  <AuditTrailSection defect={defectQuery.data} />
                </div>
              </div>
            </>
          )}
        </div>
    </>
  );
}
