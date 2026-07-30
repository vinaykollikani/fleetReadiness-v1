import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlassIcon, FunnelIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { defectApi } from '@/services/defectApi';
import { assetApi } from '@/services/assetApi';
import Badge from '@/components/Badge';
import { SEVERITY_META, STATUS_META, SEVERITY_OPTIONS, STATUS_OPTIONS, formatDate } from '@/lib/defects';
import type { DefectSeverity, DefectSortField, DefectStatus } from '@/types/defect';

interface DefectsListProps {
  accessToken: string;
}

interface Filters {
  status: DefectStatus[];
  severity: DefectSeverity[];
  assetId: string;
  reportedBy: string;
  search: string;
  sortBy: DefectSortField;
  sortOrder: 'asc' | 'desc';
  page: number;
}

const DEFAULT_FILTERS: Filters = {
  status: [],
  severity: [],
  assetId: '',
  reportedBy: '',
  search: '',
  sortBy: 'created_at',
  sortOrder: 'desc',
  page: 1,
};

function parseFiltersFromQuery(query: Record<string, string | string[] | undefined>): Filters {
  const toArray = (value: string | string[] | undefined): string[] => {
    if (!value) return [];
    return Array.isArray(value) ? value : value.split(',');
  };
  const toStr = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? '';

  return {
    status: toArray(query.status) as DefectStatus[],
    severity: toArray(query.severity) as DefectSeverity[],
    assetId: toStr(query.assetId),
    reportedBy: toStr(query.reportedBy),
    search: toStr(query.search),
    sortBy: (toStr(query.sortBy) as DefectSortField) || 'created_at',
    sortOrder: (toStr(query.sortOrder) as 'asc' | 'desc') || 'desc',
    page: Number(toStr(query.page)) || 1,
  };
}

function filtersToQuery(filters: Filters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.status.length) query.status = filters.status.join(',');
  if (filters.severity.length) query.severity = filters.severity.join(',');
  if (filters.assetId) query.assetId = filters.assetId;
  if (filters.reportedBy) query.reportedBy = filters.reportedBy;
  if (filters.search) query.search = filters.search;
  if (filters.sortBy !== 'created_at') query.sortBy = filters.sortBy;
  if (filters.sortOrder !== 'desc') query.sortOrder = filters.sortOrder;
  if (filters.page !== 1) query.page = String(filters.page);
  return query;
}

function SortIcon({ active, direction }: { active: boolean; direction: 'asc' | 'desc' }) {
  if (!active) return <span className="text-gray-300">↕</span>;
  return <span className="text-gray-600">{direction === 'asc' ? '↑' : '↓'}</span>;
}

export default function DefectsList({ accessToken }: DefectsListProps) {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  // Hydrate filter state from the URL once the router is ready, so filtered views are shareable.
  useEffect(() => {
    if (!router.isReady) return;
    const parsed = parseFiltersFromQuery(router.query);
    setFilters(parsed);
    setSearchInput(parsed.search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  // Debounce the search box before it becomes a real filter (and a URL update).
  useEffect(() => {
    const handle = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput, page: 1 }));
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  // Keep the URL in sync so filters are shareable/bookmarkable.
  useEffect(() => {
    if (!router.isReady) return;
    router.replace({ pathname: '/defects', query: filtersToQuery(filters) }, undefined, { shallow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, router.isReady]);

  const queryFilters = useMemo(
    () => ({
      status: filters.status.length === 1 ? filters.status[0] : undefined,
      severity: filters.severity.length === 1 ? filters.severity[0] : undefined,
      assetId: filters.assetId || undefined,
      reportedBy: filters.reportedBy || undefined,
      search: filters.search || undefined,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      page: filters.page,
      limit: 20,
    }),
    [filters]
  );

  const defectsQuery = useQuery({
    queryKey: ['defects', queryFilters],
    queryFn: () => defectApi.list(accessToken, queryFilters),
    enabled: Boolean(accessToken),
  });

  const assetsQuery = useQuery({
    queryKey: ['assets', 'options'],
    queryFn: () => assetApi.list(accessToken, { limit: 100 }),
    enabled: Boolean(accessToken),
    staleTime: 60_000,
  });

  // No dedicated users/reporters endpoint exists yet, so the reporter filter's
  // options are best-effort: derived from whoever appears on the current page.
  const reporterOptions = useMemo(() => {
    const map = new Map<string, string>();
    defectsQuery.data?.data.forEach((defect) => {
      if (defect.reporter) {
        map.set(defect.reporter.id, `${defect.reporter.first_name} ${defect.reporter.last_name}`);
      }
    });
    return [...map.entries()];
  }, [defectsQuery.data]);

  function toggleArrayFilter(key: 'status' | 'severity', value: string) {
    setFilters((prev) => {
      const current = prev[key] as string[];
      const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
      return { ...prev, [key]: next, page: 1 };
    });
  }

  function updateSort(sortBy: DefectSortField) {
    setFilters((prev) => ({
      ...prev,
      sortBy,
      sortOrder: prev.sortBy === sortBy && prev.sortOrder === 'desc' ? 'asc' : 'desc',
      page: 1,
    }));
  }

  function clearFilters() {
    setFilters({ ...DEFAULT_FILTERS, search: filters.search });
  }

  const activeFilterCount = filters.status.length + filters.severity.length + (filters.assetId ? 1 : 0) + (filters.reportedBy ? 1 : 0);
  const pagination = defectsQuery.data?.pagination;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by description or asset code"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen((open) => !open)}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <FunnelIcon className="h-4 w-4" />
          Filters
          {activeFilterCount > 0 && <Badge className="bg-blue-100 text-blue-800">{activeFilterCount}</Badge>}
        </button>

        <div className="flex-1" />

        <Link
          href="/defects/new"
          className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition text-sm"
        >
          Report Defect
        </Link>
      </div>

      {filtersOpen && (
        <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-900">Filters</h3>
            <div className="flex items-center gap-3">
              <button type="button" onClick={clearFilters} className="text-sm text-blue-600 hover:text-blue-700">
                Clear all
              </button>
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Close filters" className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Status</p>
              <div className="space-y-1.5">
                {STATUS_OPTIONS.map((status) => (
                  <label key={status} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={filters.status.includes(status)}
                      onChange={() => toggleArrayFilter('status', status)}
                      className="rounded text-blue-600"
                    />
                    {STATUS_META[status].label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Severity</p>
              <div className="space-y-1.5">
                {SEVERITY_OPTIONS.map((severity) => (
                  <label key={severity} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={filters.severity.includes(severity)}
                      onChange={() => toggleArrayFilter('severity', severity)}
                      className="rounded text-blue-600"
                    />
                    {SEVERITY_META[severity].label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase mb-2" htmlFor="asset-filter">
                Asset
              </label>
              <select
                id="asset-filter"
                value={filters.assetId}
                onChange={(event) => setFilters((prev) => ({ ...prev, assetId: event.target.value, page: 1 }))}
                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All assets</option>
                {assetsQuery.data?.data.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.code} - {asset.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase mb-2" htmlFor="reporter-filter">
                Reporter
              </label>
              <select
                id="reporter-filter"
                value={filters.reportedBy}
                onChange={(event) => setFilters((prev) => ({ ...prev, reportedBy: event.target.value, page: 1 }))}
                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All reporters</option>
                {reporterOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Asset</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                <th
                  className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer select-none"
                  onClick={() => updateSort('severity')}
                >
                  <span className="inline-flex items-center gap-1">
                    Severity <SortIcon active={filters.sortBy === 'severity'} direction={filters.sortOrder} />
                  </span>
                </th>
                <th
                  className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer select-none"
                  onClick={() => updateSort('status')}
                >
                  <span className="inline-flex items-center gap-1">
                    Status <SortIcon active={filters.sortBy === 'status'} direction={filters.sortOrder} />
                  </span>
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reporter</th>
                <th
                  className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer select-none"
                  onClick={() => updateSort('created_at')}
                >
                  <span className="inline-flex items-center gap-1">
                    Date <SortIcon active={filters.sortBy === 'created_at'} direction={filters.sortOrder} />
                  </span>
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {defectsQuery.isLoading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    {Array.from({ length: 7 }).map((__, cell) => (
                      <td key={cell} className="px-4 py-4">
                        <div className="h-4 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))}

              {defectsQuery.isError && !defectsQuery.isLoading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <p className="text-sm text-gray-600 mb-3">Failed to load defects, retry</p>
                    <button
                      type="button"
                      onClick={() => defectsQuery.refetch()}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              )}

              {!defectsQuery.isLoading && !defectsQuery.isError && defectsQuery.data?.data.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-gray-500">
                    No defects reported
                  </td>
                </tr>
              )}

              {!defectsQuery.isLoading &&
                defectsQuery.data?.data.map((defect) => (
                  <tr
                    key={defect.id}
                    className="hover:bg-gray-50 cursor-pointer"
                    onMouseEnter={() => setHoveredRow(defect.id)}
                    onMouseLeave={() => setHoveredRow((current) => (current === defect.id ? null : current))}
                    onClick={() => router.push(`/defects/${defect.id}`)}
                  >
                    <td className="px-4 py-4 text-sm text-gray-900 whitespace-nowrap">{defect.asset?.code ?? '—'}</td>
                    <td className="px-4 py-4 text-sm text-gray-700 max-w-xs">
                      <p className={hoveredRow === defect.id ? '' : 'truncate'}>{defect.description || defect.title}</p>
                    </td>
                    <td className="px-4 py-4">
                      <Badge className={SEVERITY_META[defect.severity].badge}>{SEVERITY_META[defect.severity].label}</Badge>
                    </td>
                    <td className="px-4 py-4">
                      <Badge className={STATUS_META[defect.status].badge}>{STATUS_META[defect.status].label}</Badge>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-700 whitespace-nowrap">
                      {defect.reporter ? `${defect.reporter.first_name} ${defect.reporter.last_name}` : '—'}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-500 whitespace-nowrap">{formatDate(defect.created_at)}</td>
                    <td className="px-4 py-4 text-sm whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                      <Link href={`/defects/${defect.id}`} className="text-blue-600 hover:text-blue-700 mr-3">
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <p className="text-sm text-gray-600">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
