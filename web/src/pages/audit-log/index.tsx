import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { auditApi } from '@/services/auditApi';
import { ApiError } from '@/services/api';
import AuditLogTable from '@/components/AuditLogTable';
import DateRangePicker from '@/components/DateRangePicker';
import type { AuditEntityType } from '@/types/auditLog';

const VIEW_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
const EXPORT_ROLES = ['admin'];
const ENTITY_TYPE_OPTIONS: AuditEntityType[] = ['asset', 'defect', 'case', 'work_order', 'technician', 'part', 'document'];

interface Filters {
  entityType: AuditEntityType | '';
  action: string;
  userId: string;
  dateFrom: string;
  dateTo: string;
  page: number;
}

const DEFAULT_FILTERS: Filters = { entityType: '', action: '', userId: '', dateFrom: '', dateTo: '', page: 1 };

function ExportModal({ onClose, onExport, isExporting }: { onClose: () => void; onExport: (dateFrom: string, dateTo: string) => void; isExporting: boolean }) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 px-4">
      <div className="w-full max-w-md rounded-lg bg-white shadow-lg">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">Export Audit Log</h2>
        </div>
        <div className="px-6 py-4">
          <DateRangePicker dateFrom={dateFrom} dateTo={dateTo} onChange={({ dateFrom: f, dateTo: t }) => { setDateFrom(f); setDateTo(t); }} />
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button
            type="button"
            disabled={!dateFrom || !dateTo || isExporting}
            onClick={() => onExport(dateFrom, dateTo)}
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
          >
            {isExporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AuditLogPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [exportOpen, setExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const canView = user?.roles.some((role) => VIEW_ROLES.includes(role)) ?? false;
  const canExport = user?.roles.some((role) => EXPORT_ROLES.includes(role)) ?? false;

  useEffect(() => {
    if (isAuthenticated && user && !canView) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, user, canView, router]);

  const queryFilters = useMemo(
    () => ({
      entity_type: filters.entityType || undefined,
      action: filters.action || undefined,
      user_id: filters.userId || undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      page: filters.page,
      limit: 50,
    }),
    [filters]
  );

  const auditQuery = useQuery({
    queryKey: ['audit-log', queryFilters],
    queryFn: () => auditApi.list(accessToken as string, queryFilters),
    enabled: Boolean(accessToken) && canView,
  });

  if (!isAuthenticated || !accessToken || !user || !canView) {
    return null;
  }

  const pagination = auditQuery.data?.pagination;

  async function handleExport(dateFrom: string, dateTo: string) {
    setIsExporting(true);
    try {
      await auditApi.exportCsv(accessToken as string, { entity_type: filters.entityType || undefined, date_from: dateFrom, date_to: dateTo });
      toast.success('Export started');
      setExportOpen(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Failed to export audit log');
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <>
      <Head>
        <title>Audit Log · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-gray-900">Audit Log</h1>
          {canExport && (
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Export
            </button>
          )}
        </div>

        <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="mb-1 text-xs font-medium uppercase text-gray-500">Entity Type</p>
              <select
                value={filters.entityType}
                onChange={(event) => setFilters((prev) => ({ ...prev, entityType: event.target.value as AuditEntityType | '', page: 1 }))}
                className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All entities</option>
                {ENTITY_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium uppercase text-gray-500">Action</p>
              <input
                type="text"
                value={filters.action}
                onChange={(event) => setFilters((prev) => ({ ...prev, action: event.target.value, page: 1 }))}
                placeholder="e.g. status_updated"
                className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <p className="mb-1 text-xs font-medium uppercase text-gray-500">User</p>
              <input
                type="text"
                value={filters.userId}
                onChange={(event) => setFilters((prev) => ({ ...prev, userId: event.target.value, page: 1 }))}
                placeholder="Search by name…"
                className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <DateRangePicker
                dateFrom={filters.dateFrom}
                dateTo={filters.dateTo}
                onChange={({ dateFrom, dateTo }) => setFilters((prev) => ({ ...prev, dateFrom, dateTo, page: 1 }))}
              />
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow">
          <div className="overflow-x-auto">
            {auditQuery.isLoading && <div className="h-64 animate-pulse bg-gray-50" />}

            {auditQuery.isError && !auditQuery.isLoading && (
              <div className="p-6 text-center">
                <p className="mb-3 text-sm text-gray-600">Failed to load the audit log, retry</p>
                <button
                  type="button"
                  onClick={() => auditQuery.refetch()}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Retry
                </button>
              </div>
            )}

            {!auditQuery.isLoading && !auditQuery.isError && <AuditLogTable entries={auditQuery.data?.data ?? []} />}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
              <p className="text-sm text-gray-600">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {exportOpen && <ExportModal onClose={() => setExportOpen(false)} onExport={handleExport} isExporting={isExporting} />}
    </>
  );
}
