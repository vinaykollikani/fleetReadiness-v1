import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlassIcon, FunnelIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { workOrderApi } from '@/services/workOrderApi';
import Badge from '@/components/Badge';
import { CASE_PRIORITY_META } from '@/lib/cases';
import { WORK_ORDER_PRIORITY_OPTIONS, WORK_ORDER_STATUS_META, WORK_ORDER_STATUS_OPTIONS } from '@/lib/workOrders';
import { formatDate } from '@/lib/defects';
import type { WorkOrderPriority, WorkOrderStatus } from '@/types/workOrder';

interface WorkOrdersListProps {
  accessToken: string;
}

interface Filters {
  status: WorkOrderStatus[];
  priority: WorkOrderPriority[];
  myOrders: boolean;
  search: string;
  page: number;
}

const DEFAULT_FILTERS: Filters = { status: [], priority: [], myOrders: false, search: '', page: 1 };

function parseFiltersFromQuery(query: Record<string, string | string[] | undefined>): Filters {
  const toArray = (value: string | string[] | undefined): string[] => (!value ? [] : Array.isArray(value) ? value : value.split(','));
  const toStr = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? '';

  return {
    status: toArray(query.status) as WorkOrderStatus[],
    priority: toArray(query.priority) as WorkOrderPriority[],
    myOrders: toStr(query.myOrders) === 'true',
    search: toStr(query.search),
    page: Number(toStr(query.page)) || 1,
  };
}

function filtersToQuery(filters: Filters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.status.length) query.status = filters.status.join(',');
  if (filters.priority.length) query.priority = filters.priority.join(',');
  if (filters.myOrders) query.myOrders = 'true';
  if (filters.search) query.search = filters.search;
  if (filters.page !== 1) query.page = String(filters.page);
  return query;
}

export default function WorkOrdersList({ accessToken }: WorkOrdersListProps) {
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
    router.replace({ pathname: '/work-orders', query: filtersToQuery(filters) }, undefined, { shallow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, router.isReady]);

  const queryFilters = useMemo(
    () => ({
      status: filters.status.length === 1 ? filters.status[0] : undefined,
      myOrders: filters.myOrders || undefined,
      search: filters.search || undefined,
      page: filters.page,
      limit: 20,
    }),
    [filters]
  );

  const workOrdersQuery = useQuery({
    queryKey: ['work-orders', queryFilters],
    queryFn: () => workOrderApi.list(accessToken, queryFilters),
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
    setFilters({ ...DEFAULT_FILTERS, search: filters.search, myOrders: filters.myOrders });
  }

  // Client-side priority filter: the backend's GET /work-orders has no priority query
  // param (only status/assignedTo/assetId/caseId/my_orders/search), so this narrows
  // within the current page rather than at the source.
  const rows = useMemo(() => {
    const data = workOrdersQuery.data?.data ?? [];
    if (filters.priority.length === 0) return data;
    return data.filter((wo) => filters.priority.includes(wo.priority));
  }, [workOrdersQuery.data, filters.priority]);

  const activeFilterCount = filters.status.length + filters.priority.length;
  const pagination = workOrdersQuery.data?.pagination;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <div className="inline-flex rounded-lg border border-gray-300 p-0.5 bg-white">
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, myOrders: false, page: 1 }))}
            className={`px-3 py-1.5 rounded-md text-sm font-medium ${!filters.myOrders ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            All Orders
          </button>
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, myOrders: true, page: 1 }))}
            className={`px-3 py-1.5 rounded-md text-sm font-medium ${filters.myOrders ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            My Orders
          </button>
        </div>

        <div className="relative flex-1 max-w-md">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search work orders"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Status</p>
              <div className="space-y-1.5">
                {WORK_ORDER_STATUS_OPTIONS.map((status) => (
                  <label key={status} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={filters.status.includes(status)}
                      onChange={() => toggleArrayFilter('status', status)}
                      className="rounded text-blue-600"
                    />
                    {WORK_ORDER_STATUS_META[status].label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Priority</p>
              <div className="space-y-1.5">
                {WORK_ORDER_PRIORITY_OPTIONS.map((priority) => (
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
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">WO #</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Asset</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Case #</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Priority</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned To</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Started</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {workOrdersQuery.isLoading &&
                Array.from({ length: 8 }).map((_, index) => (
                  <tr key={index}>
                    {Array.from({ length: 8 }).map((__, cell) => (
                      <td key={cell} className="px-4 py-4">
                        <div className="h-4 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))}

              {workOrdersQuery.isError && !workOrdersQuery.isLoading && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center">
                    <p className="text-sm text-gray-600 mb-3">Failed to load work orders, retry</p>
                    <button
                      type="button"
                      onClick={() => workOrdersQuery.refetch()}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              )}

              {!workOrdersQuery.isLoading && !workOrdersQuery.isError && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-gray-500">
                    No work orders found
                  </td>
                </tr>
              )}

              {!workOrdersQuery.isLoading &&
                rows.map((workOrder) => (
                  <tr key={workOrder.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push(`/work-orders/${workOrder.id}`)}>
                    <td className="px-4 py-4 text-sm font-medium text-gray-900 whitespace-nowrap">{workOrder.work_order_number}</td>
                    <td className="px-4 py-4 text-sm text-gray-700 whitespace-nowrap">{workOrder.asset?.code ?? '—'}</td>
                    <td className="px-4 py-4 text-sm text-gray-700 whitespace-nowrap">{workOrder.case?.case_number ?? '—'}</td>
                    <td className="px-4 py-4">
                      <Badge className={CASE_PRIORITY_META[workOrder.priority].badge}>{CASE_PRIORITY_META[workOrder.priority].label}</Badge>
                    </td>
                    <td className="px-4 py-4">
                      <Badge className={WORK_ORDER_STATUS_META[workOrder.status].badge}>{WORK_ORDER_STATUS_META[workOrder.status].label}</Badge>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-700 whitespace-nowrap">
                      {workOrder.assignee ? `${workOrder.assignee.first_name} ${workOrder.assignee.last_name}` : 'Unassigned'}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-500 whitespace-nowrap">{workOrder.started_at ? formatDate(workOrder.started_at) : '—'}</td>
                    <td className="px-4 py-4 text-sm whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                      <Link href={`/work-orders/${workOrder.id}`} className="text-blue-600 hover:text-blue-700">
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
