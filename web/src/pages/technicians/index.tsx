import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlassIcon, FunnelIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { technicianApi } from '@/services/technicianApi';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import TechnicianCard from '@/components/TechnicianCard';
import Badge from '@/components/Badge';
import { TECHNICIAN_STATUS_META, TECHNICIAN_STATUS_OPTIONS } from '@/lib/technicians';
import type { TechnicianStatus } from '@/types/technician';

const CREATE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

interface Filters {
  status: TechnicianStatus | '';
  skillName: string;
  locationId: string;
  search: string;
  page: number;
}

const DEFAULT_FILTERS: Filters = { status: '', skillName: '', locationId: '', search: '', page: 1 };

function parseFiltersFromQuery(query: Record<string, string | string[] | undefined>): Filters {
  const toStr = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? '';
  return {
    status: toStr(query.status) as TechnicianStatus | '',
    skillName: toStr(query.skillName),
    locationId: toStr(query.locationId),
    search: toStr(query.search),
    page: Number(toStr(query.page)) || 1,
  };
}

function filtersToQuery(filters: Filters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.status) query.status = filters.status;
  if (filters.skillName) query.skillName = filters.skillName;
  if (filters.locationId) query.locationId = filters.locationId;
  if (filters.search) query.search = filters.search;
  if (filters.page !== 1) query.page = String(filters.page);
  return query;
}

export default function TechniciansPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(searchInput, 300);

  useEffect(() => {
    if (!router.isReady) return;
    const parsed = parseFiltersFromQuery(router.query);
    setFilters(parsed);
    setSearchInput(parsed.search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  useEffect(() => {
    setFilters((prev) => (prev.search === debouncedSearch ? prev : { ...prev, search: debouncedSearch, page: 1 }));
  }, [debouncedSearch]);

  useEffect(() => {
    if (!router.isReady) return;
    router.replace({ pathname: '/technicians', query: filtersToQuery(filters) }, undefined, { shallow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, router.isReady]);

  const queryFilters = useMemo(
    () => ({
      status: filters.status || undefined,
      skill_name: filters.skillName || undefined,
      location_id: filters.locationId || undefined,
      search: filters.search || undefined,
      page: filters.page,
      limit: 21,
    }),
    [filters]
  );

  const techniciansQuery = useQuery({
    queryKey: ['technicians', 'paged', queryFilters],
    queryFn: () => technicianApi.listPaged(accessToken as string, queryFilters),
    enabled: Boolean(accessToken),
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canCreate = user?.roles.some((role) => CREATE_ROLES.includes(role)) ?? false;
  const activeFilterCount = (filters.status ? 1 : 0) + (filters.skillName ? 1 : 0) + (filters.locationId ? 1 : 0);
  const pagination = techniciansQuery.data?.pagination;

  function clearFilters() {
    setFilters({ ...DEFAULT_FILTERS, search: filters.search });
  }

  return (
    <>
      <Head>
        <title>Technicians · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <h1 className="mb-6 text-2xl font-bold text-gray-900">Technicians</h1>

        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by name, email, or employee #"
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <FunnelIcon className="h-4 w-4" />
            Filters
            {activeFilterCount > 0 && <Badge className="bg-blue-100 text-blue-800">{activeFilterCount}</Badge>}
          </button>

          <div className="flex-1" />

          {canCreate && (
            <Link
              href="/technicians/new"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              New Technician
            </Link>
          )}
        </div>

        {filtersOpen && (
          <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="mb-2 text-xs font-medium uppercase text-gray-500">Status</p>
                <select
                  value={filters.status}
                  onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value as TechnicianStatus | '', page: 1 }))}
                  className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All statuses</option>
                  {TECHNICIAN_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {TECHNICIAN_STATUS_META[status].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium uppercase text-gray-500">Skill</p>
                <input
                  type="text"
                  value={filters.skillName}
                  onChange={(event) => setFilters((prev) => ({ ...prev, skillName: event.target.value, page: 1 }))}
                  placeholder="e.g. Electrical"
                  className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <p className="mb-2 text-xs font-medium uppercase text-gray-500">Location ID</p>
                <input
                  type="text"
                  value={filters.locationId}
                  onChange={(event) => setFilters((prev) => ({ ...prev, locationId: event.target.value, page: 1 }))}
                  placeholder="UUID (no location directory yet)"
                  className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
        )}

        {techniciansQuery.isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-40 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        )}

        {techniciansQuery.isError && !techniciansQuery.isLoading && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="mb-3 text-sm text-gray-600">Failed to load technicians, retry</p>
            <button
              type="button"
              onClick={() => techniciansQuery.refetch()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {!techniciansQuery.isLoading && !techniciansQuery.isError && (techniciansQuery.data?.data.length ?? 0) === 0 && (
          <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500 shadow">No technicians found</div>
        )}

        {!techniciansQuery.isLoading && (techniciansQuery.data?.data.length ?? 0) > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {techniciansQuery.data?.data.map((technician) => (
              <TechnicianCard key={technician.id} technician={technician} />
            ))}
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between">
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
    </>
  );
}
