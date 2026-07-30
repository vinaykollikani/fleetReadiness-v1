import { useState } from 'react';
import Head from 'next/head';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { partApi } from '@/services/partApi';
import { assetApi } from '@/services/assetApi';
import { ApiError } from '@/services/api';
import Badge from '@/components/Badge';
import InventoryTable, { STOCK_STATUS_META } from '@/components/InventoryTable';
import type { CreatePartPayload } from '@/types/part';

const CREATE_PART_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
const ADJUST_ROLES = ['admin', 'fleet_manager'];

type Tab = 'catalog' | 'stock';

const EMPTY_PART: CreatePartPayload = {
  part_number: '',
  name: '',
  category: '',
  manufacturer: '',
  unit_cost: 0,
  reorder_threshold: 0,
  reorder_quantity: 0,
  description: '',
  location_id: '',
};

function NewPartModal({ accessToken, onClose }: { accessToken: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreatePartPayload>(EMPTY_PART);

  const locationsQuery = useQuery({
    queryKey: ['locations'],
    queryFn: () => assetApi.getLocations(accessToken),
    staleTime: 5 * 60_000,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      partApi.create(accessToken, {
        part_number: form.part_number,
        name: form.name,
        category: form.category,
        manufacturer: form.manufacturer || undefined,
        unit_cost: Number(form.unit_cost),
        reorder_threshold: form.reorder_threshold ? Number(form.reorder_threshold) : undefined,
        reorder_quantity: form.reorder_quantity ? Number(form.reorder_quantity) : undefined,
        description: form.description || undefined,
        location_id: form.location_id || undefined,
      }),
    onSuccess: () => {
      toast.success('Part created');
      queryClient.invalidateQueries({ queryKey: ['parts'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Failed to create part'),
  });

  const valid = form.part_number.trim() && form.name.trim() && form.category.trim() && Number(form.unit_cost) >= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 px-4">
      <div className="w-full max-w-lg rounded-lg bg-white shadow-lg">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">New Part</h2>
        </div>
        <div className="grid max-h-[70vh] grid-cols-1 gap-4 overflow-y-auto px-6 py-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Part Number</label>
            <input
              type="text"
              value={form.part_number}
              onChange={(event) => setForm((prev) => ({ ...prev, part_number: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Category</label>
            <input
              type="text"
              value={form.category}
              onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Manufacturer</label>
            <input
              type="text"
              value={form.manufacturer}
              onChange={(event) => setForm((prev) => ({ ...prev, manufacturer: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Unit Cost</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.unit_cost}
              onChange={(event) => setForm((prev) => ({ ...prev, unit_cost: Number(event.target.value) }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Reorder Threshold</label>
            <input
              type="number"
              min={0}
              value={form.reorder_threshold}
              onChange={(event) => setForm((prev) => ({ ...prev, reorder_threshold: Number(event.target.value) }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Reorder Quantity</label>
            <input
              type="number"
              min={0}
              value={form.reorder_quantity}
              onChange={(event) => setForm((prev) => ({ ...prev, reorder_quantity: Number(event.target.value) }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Location</label>
            <select
              disabled={locationsQuery.isLoading}
              value={form.location_id}
              onChange={(event) => setForm((prev) => ({ ...prev, location_id: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
            >
              <option value="">{locationsQuery.isLoading ? 'Loading locations…' : '-- Optional --'}</option>
              {locationsQuery.data?.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button
            type="button"
            disabled={!valid || createMutation.isPending}
            onClick={() => createMutation.mutate()}
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
          >
            {createMutation.isPending ? 'Saving…' : 'Create Part'}
          </button>
        </div>
      </div>
    </div>
  );
}

function PartsCatalogTab({ accessToken, canCreate }: { accessToken: string; canCreate: boolean }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const partsQuery = useQuery({
    queryKey: ['parts', { search, category, manufacturer, lowStockOnly }],
    queryFn: () =>
      partApi.list(accessToken, {
        search: search || undefined,
        category: category || undefined,
        manufacturer: manufacturer || undefined,
        low_stock: lowStockOnly || undefined,
        limit: 50,
      }),
    enabled: Boolean(accessToken),
  });

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search parts"
          className="max-w-xs rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <input
          type="text"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          placeholder="Category"
          className="max-w-[10rem] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <input
          type="text"
          value={manufacturer}
          onChange={(event) => setManufacturer(event.target.value)}
          placeholder="Manufacturer"
          className="max-w-[10rem] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={lowStockOnly} onChange={(event) => setLowStockOnly(event.target.checked)} className="rounded text-blue-600" />
          Low stock only
        </label>
        <div className="flex-1" />
        {canCreate && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            New Part
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Part #</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Stock Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Qty Available</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Reorder Threshold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {partsQuery.isLoading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    {Array.from({ length: 6 }).map((__, cell) => (
                      <td key={cell} className="px-4 py-4">
                        <div className="h-4 animate-pulse rounded bg-gray-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {!partsQuery.isLoading && (partsQuery.data?.data.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-500">
                    No parts found
                  </td>
                </tr>
              )}

              {!partsQuery.isLoading &&
                partsQuery.data?.data.map((part) => (
                  <tr key={part.id}>
                    <td className="whitespace-nowrap px-4 py-4 font-mono text-sm text-gray-900">{part.part_number ?? part.sku}</td>
                    <td className="px-4 py-4 text-sm text-gray-900">{part.name}</td>
                    <td className="px-4 py-4 text-sm text-gray-700">{part.category ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-4">
                      <Badge className={STOCK_STATUS_META[part.stock_status].badge}>{STOCK_STATUS_META[part.stock_status].label}</Badge>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-700">{part.quantity_available}</td>
                    <td className="px-4 py-4 text-sm text-gray-700">{part.reorder_threshold}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && <NewPartModal accessToken={accessToken} onClose={() => setModalOpen(false)} />}
    </div>
  );
}

export default function InventoryPage() {
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const [tab, setTab] = useState<Tab>('catalog');

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canCreate = user?.roles.some((role) => CREATE_PART_ROLES.includes(role)) ?? false;
  const canAdjust = user?.roles.some((role) => ADJUST_ROLES.includes(role)) ?? false;

  return (
    <>
      <Head>
        <title>Inventory · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <h1 className="mb-6 text-2xl font-bold text-gray-900">Inventory</h1>

        <div className="mb-6 inline-flex rounded-lg border border-gray-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${tab === 'catalog' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            Parts Catalog
          </button>
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${tab === 'stock' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            Stock Levels
          </button>
        </div>

        {tab === 'catalog' && <PartsCatalogTab accessToken={accessToken} canCreate={canCreate} />}
        {tab === 'stock' && <InventoryTable accessToken={accessToken} canAdjust={canAdjust} />}
      </div>
    </>
  );
}
