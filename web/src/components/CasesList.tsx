import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlassIcon, FunnelIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { caseApi } from '@/services/caseApi';
import { technicianApi } from '@/services/technicianApi';
import Badge from '@/components/Badge';
import SLABadge from '@/components/SLABadge';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { CASE_PRIORITY_META, CASE_PRIORITY_OPTIONS, CASE_STATUS_META, CASE_STATUS_OPTIONS } from '@/lib/cases';
import type { CasePriority, CaseSlaFilter, CaseStatus } from '@/types/case';
import type { TechnicianListItem } from '@/types/technician';

interface CasesListProps {
  accessToken: string;
}

interface Filters {
  status: CaseStatus[];
  priority: CasePriority[];
  slaStatus: CaseSlaFilter | 'all';
  assignedTo: string;
  assignedToName: string;
  search: string;
  page: number;
}

const DEFAULT_FILTERS: Filters = {
  status: [],
  priority: [],
  slaStatus: 'all',
  assignedTo: '',
  assignedToName: '',
  search: '',
  page: 1,
};

function parseFiltersFromQuery(query: Record<string, string | string[] | undefined>): Filters {
  const toArray = (value: string | string[] | undefined): string[] => (!value ? [] : Array.isArray(value) ? value : value.split(','));
  const toStr = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? '';

  return {
    status: toArray(query.status) as CaseStatus[],
    priority: toArray(query.priority) as CasePriority[],
    slaStatus: (toStr(query.slaStatus) as CaseSlaFilter) || 'all',
    assignedTo: toStr(query.assignedTo),
    assignedToName: toStr(query.assignedToName),
    search: toStr(query.search),
    page: Number(toStr(query.page)) || 1,
  };
}

function filtersToQuery(filters: Filters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.status.length) query.status = filters.status.join(',');
  if (filters.priority.length) query.priority = filters.priority.join(',');
  if (filters.slaStatus !== 'all') query.slaStatus = filters.slaStatus;
  if (filters.assignedTo) query.assignedTo = filters.assignedTo;
  if (filters.assignedToName) query.assignedToName = filters.assignedToName;
  if (filters.search) query.search = filters.search;
  if (filters.page !== 1) query.page = String(filters.page);
  return query;
}

function AssignedToFilter({
  accessToken,
  value,
  displayName,
  onChange,
}: {
  accessToken: string;
  value: string;
  displayName: string;
  onChange: (id: string, name: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const debouncedQuery = useDebouncedValue(query, 300);

  const techniciansQuery = useQuery({
    queryKey: ['technicians', 'filter-search', debouncedQuery],
    queryFn: () => technicianApi.list(accessToken, { search: debouncedQuery, availableOnly: false }),
    enabled: Boolean(accessToken) && open,
    staleTime: 30_000,
  });

  const options: TechnicianListItem[] = techniciansQuery.data ?? [];

  return (
    <div className="relative">
      <input
        type="text"
        value={open ? query : displayName}
        onFocus={() => {
          setOpen(true);
          setQuery('');
        }}
        onChange={(event) => setQuery(event.target.value)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search technician…"
        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {value && !open && (
        <button
          type="button"
          onClick={() => onChange('', '')}
          aria-label="Clear assignee filter"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
        >
          <XMarkIcon className="h-4 w-4" />
        </button>
      )}
      {open && (
        <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {options.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">No matching technicians</li>}
          {options.map((technician) => (
            <li key={technician.id}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(technician.id, technician.name ?? 'Unknown');
                  setOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
              >
                {technician.name ?? 'Unknown'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CasesList({ accessToken }: CasesListProps) {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    if (!router.isReady) return;
    const parsed = parseFiltersFromQuery(router.query);
    setFilters(parsed);
    setSearchInput(parsed.search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  useEffect(() => {
    const handle = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput, page: 1 }));
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    if (!router.isReady) return;
    router.replace({ pathname: '/cases', query: filtersToQuery(filters) }, undefined, { shallow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, router.isReady]);

  const queryFilters = useMemo(
    () => ({
      status: filters.status.length === 1 ? filters.status[0] : undefined,
      priority: filters.priority.length === 1 ? filters.priority[0] : undefined,
      slaStatus: filters.slaStatus === 'all' ? undefined : filters.slaStatus,
      assignedTo: filters.assignedTo || undefined,
      search: filters.search || undefined,
      sortBy: 'sla_due_at' as const,
      sortOrder: 'asc' as const,
      page: filters.page,
      limit: 20,
    }),
    [filters]
  );

  const casesQuery = useQuery({
    queryKey: ['cases', queryFilters],
    queryFn: () => caseApi.list(accessToken, queryFilters),
    enabled: Boolean(accessToken),
  });

  function toggleArrayFilter(key: 'status' | 'priority', value: string) {
    setFilters((prev) => {
      const current = prev[key] as string[];
      const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
      return { ...prev, [key]: next, page: 1 };
    });
  }

  function clearFilters() {
    setFilters({ ...DEFAULT_FILTERS, search: filters.search });
  }

  const activeFilterCount =
    filters.status.length + filters.priority.length + (filters.slaStatus !== 'all' ? 1 : 0) + (filters.assignedTo ? 1 : 0);
  const pagination = casesQuery.data?.pagination;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by case #, asset code, or title"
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
          href="/cases/new"
          className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition text-sm"
        >
          New Case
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
                {CASE_STATUS_OPTIONS.map((status) => (
                  <label key={status} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={filters.status.includes(status)}
                      onChange={() => toggleArrayFilter('status', status)}
                      className="rounded text-blue-600"
                    />
                    {CASE_STATUS_META[status].label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Priority</p>
              <div className="space-y-1.5">
                {CASE_PRIORITY_OPTIONS.map((priority) => (
                  <label key={priority} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={filters.priority.includes(priority)}
                      onChange={() => toggleArrayFilter('priority', priority)}
                      className="rounded text-blue-600"
                    />
                    {CASE_PRIORITY_META[priority].label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">SLA Status</p>
              <div className="space-y-1.5">
                {(['all', 'overdue', 'due_soon', 'on_track'] as const).map((option) => (
                  <label key={option} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="radio"
                      name="slaStatus"
                      checked={filters.slaStatus === option}
                      onChange={() => setFilters((prev) => ({ ...prev, slaStatus: option, page: 1 }))}
                      className="text-blue-600"
                    />
                    {option === 'all' ? 'All' : option === 'due_soon' ? 'Due Soon' : option === 'on_track' ? 'On Track' : 'Overdue'}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Assigned To</p>
              <AssignedToFilter
                accessToken={accessToken}
                value={filters.assignedTo}
                displayName={filters.assignedToName}
                onChange={(id, name) => setFilters((prev) => ({ ...prev, assignedTo: id, assignedToName: name, page: 1 }))}
              />
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Case #</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Asset</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Priority</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned To</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SLA Deadline</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {casesQuery.isLoading &&
                Array.from({ length: 8 }).map((_, index) => (
                  <tr key={index}>
                    {Array.from({ length: 8 }).map((__, cell) => (
                      <td key={cell} className="px-4 py-4">
                        <div className="h-4 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))}

              {casesQuery.isError && !casesQuery.isLoading && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center">
                    <p className="text-sm text-gray-600 mb-3">Failed to load cases, retry</p>
                    <button
                      type="button"
                      onClick={() => casesQuery.refetch()}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              )}

              {!casesQuery.isLoading && !casesQuery.isError && casesQuery.data?.data.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-gray-500">
                    No maintenance cases found
                  </td>
                </tr>
              )}

              {!casesQuery.isLoading &&
                casesQuery.data?.data.map((maintenanceCase) => (
                  <tr
                    key={maintenanceCase.id}
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => router.push(`/cases/${maintenanceCase.id}`)}
                  >
                    <td className="px-4 py-4 text-sm font-medium text-gray-900 whitespace-nowrap">{maintenanceCase.case_number}</td>
                    <td className="px-4 py-4 text-sm text-gray-700 whitespace-nowrap">{maintenanceCase.asset?.code ?? '—'}</td>
                    <td className="px-4 py-4 text-sm text-gray-700 max-w-xs truncate">{maintenanceCase.title ?? '—'}</td>
                    <td className="px-4 py-4">
                      <Badge className={CASE_PRIORITY_META[maintenanceCase.priority].badge}>{CASE_PRIORITY_META[maintenanceCase.priority].label}</Badge>
                    </td>
                    <td className="px-4 py-4">
                      <Badge className={CASE_STATUS_META[maintenanceCase.status].badge}>{CASE_STATUS_META[maintenanceCase.status].label}</Badge>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-700 whitespace-nowrap">
                      {maintenanceCase.assignee ? `${maintenanceCase.assignee.first_name} ${maintenanceCase.assignee.last_name}` : 'Unassigned'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <SLABadge slaDueAt={maintenanceCase.sla_due_at} slaStatus={maintenanceCase.sla_status} />
                    </td>
                    <td className="px-4 py-4 text-sm whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                      <Link href={`/cases/${maintenanceCase.id}`} className="text-blue-600 hover:text-blue-700">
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
