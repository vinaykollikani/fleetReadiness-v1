import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlassIcon, FunnelIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { assetApi } from '@/services/assetApi';
import Badge from '@/components/Badge';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { ASSET_STATUS_META, ASSET_STATUS_OPTIONS, ASSET_TYPE_META, ASSET_TYPE_OPTIONS } from '@/lib/assets';
import type { AssetStatus, AssetType } from '@/types/asset';

interface AssetsListProps {
  accessToken: string;
}

interface Filters {
  status: AssetStatus | '';
  assetType: AssetType | '';
  manufacturer: string;
  locationId: string;
  search: string;
  page: number;
}

const DEFAULT_FILTERS: Filters = { status: '', assetType: '', manufacturer: '', locationId: '', search: '', page: 1 };

function parseFiltersFromQuery(query: Record<string, string | string[] | undefined>): Filters {
  const toStr = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? '';
  return {
    status: toStr(query.status) as AssetStatus | '',
    assetType: toStr(query.assetType) as AssetType | '',
    manufacturer: toStr(query.manufacturer),
    locationId: toStr(query.locationId),
    search: toStr(query.search),
    page: Number(toStr(query.page)) || 1,
  };
}

function filtersToQuery(filters: Filters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.status) query.status = filters.status;
  if (filters.assetType) query.assetType = filters.assetType;
  if (filters.manufacturer) query.manufacturer = filters.manufacturer;
  if (filters.locationId) query.locationId = filters.locationId;
  if (filters.search) query.search = filters.search;
  if (filters.page !== 1) query.page = String(filters.page);
  return query;
}

export default function AssetsList({ accessToken }: AssetsListProps) {
  const router = useRouter();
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
    router.replace({ pathname: '/assets', query: filtersToQuery(filters) }, undefined, { shallow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, router.isReady]);

  const queryFilters = useMemo(
    () => ({
      status: filters.status || undefined,
      assetType: filters.assetType || undefined,
      manufacturer: filters.manufacturer || undefined,
      locationId: filters.locationId || undefined,
      search: filters.search || undefined,
      page: filters.page,
      limit: 20,
    }),
    [filters]
  );

  const assetsQuery = useQuery({
    queryKey: ['assets', queryFilters],
    queryFn: () => assetApi.list(accessToken, queryFilters),
    enabled: Boolean(accessToken),
  });

  function clearFilters() {
    setFilters({ ...DEFAULT_FILTERS, search: filters.search });
  }

  const activeFilterCount =
    (filters.status ? 1 : 0) + (filters.assetType ? 1 : 0) + (filters.manufacturer ? 1 : 0) + (filters.locationId ? 1 : 0);
  const pagination = assetsQuery.data?.pagination;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-md flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by code or name"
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

        <Link
          href="/assets/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
        >
          New Asset
        </Link>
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="mb-2 text-xs font-medium uppercase text-gray-500">Asset Type</p>
              <select
                value={filters.assetType}
                onChange={(event) => setFilters((prev) => ({ ...prev, assetType: event.target.value as AssetType | '', page: 1 }))}
                className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All types</option>
                {ASSET_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {ASSET_TYPE_META[type]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium uppercase text-gray-500">Status</p>
              <select
                value={filters.status}
                onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value as AssetStatus | '', page: 1 }))}
                className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All statuses</option>
                {ASSET_STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {ASSET_STATUS_META[status].label} ({status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium uppercase text-gray-500">Manufacturer</p>
              <input
                type="text"
                value={filters.manufacturer}
                onChange={(event) => setFilters((prev) => ({ ...prev, manufacturer: event.target.value, page: 1 }))}
                placeholder="e.g. DJI"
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

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Code</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Type</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Manufacturer</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Location</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {assetsQuery.isLoading &&
                Array.from({ length: 8 }).map((_, index) => (
                  <tr key={index}>
                    {Array.from({ length: 7 }).map((__, cell) => (
                      <td key={cell} className="px-4 py-4">
                        <div className="h-4 animate-pulse rounded bg-gray-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {assetsQuery.isError && !assetsQuery.isLoading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <p className="mb-3 text-sm text-gray-600">Failed to load assets, retry</p>
                    <button
                      type="button"
                      onClick={() => assetsQuery.refetch()}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              )}

              {!assetsQuery.isLoading && !assetsQuery.isError && assetsQuery.data?.data.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-gray-500">
                    No assets found
                  </td>
                </tr>
              )}

              {!assetsQuery.isLoading &&
                assetsQuery.data?.data.map((asset) => (
                  <tr key={asset.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/assets/${asset.id}`)}>
                    <td className="whitespace-nowrap px-4 py-4 font-mono text-sm font-medium text-gray-900">{asset.code}</td>
                    <td className="px-4 py-4 text-sm text-gray-700">{asset.name}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">{ASSET_TYPE_META[asset.asset_type as AssetType] ?? asset.asset_type}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">{asset.manufacturer || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-4">
                      <Badge className={ASSET_STATUS_META[asset.status].badge}>{ASSET_STATUS_META[asset.status].label}</Badge>
                      <span className="mt-0.5 block text-xs text-gray-400">{asset.status}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">{asset.location_id ? asset.location_id.slice(0, 8) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm" onClick={(event) => event.stopPropagation()}>
                      <Link href={`/assets/${asset.id}/edit`} className="text-blue-600 hover:text-blue-700">
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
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
  );
}
