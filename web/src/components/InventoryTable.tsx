import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { inventoryApi } from '@/services/inventoryApi';
import Badge from '@/components/Badge';
import AdjustStockModal from '@/components/AdjustStockModal';
import type { InventoryRow, StockStatus } from '@/types/part';

export const STOCK_STATUS_META: Record<StockStatus, { label: string; badge: string }> = {
  in_stock: { label: 'In Stock', badge: 'bg-green-100 text-green-800' },
  low_stock: { label: 'Low Stock', badge: 'bg-amber-100 text-amber-800' },
  out_of_stock: { label: 'Out of Stock', badge: 'bg-red-100 text-red-800' },
};

const SEVERITY_META: Record<string, { label: string; badge: string; rank: number }> = {
  out_of_stock: { label: 'Out of Stock', badge: 'bg-red-100 text-red-800', rank: 0 },
  critical: { label: 'Critical', badge: 'bg-orange-100 text-orange-800', rank: 1 },
  low: { label: 'Low', badge: 'bg-amber-100 text-amber-800', rank: 2 },
};

interface InventoryTableProps {
  accessToken: string;
  canAdjust: boolean;
}

export default function InventoryTable({ accessToken, canAdjust }: InventoryTableProps) {
  const [stockStatus, setStockStatus] = useState<StockStatus | ''>('');
  const [adjustTarget, setAdjustTarget] = useState<InventoryRow | null>(null);

  const alertsQuery = useQuery({
    queryKey: ['inventory', 'reorder-alerts'],
    queryFn: () => inventoryApi.reorderAlerts(accessToken),
    enabled: Boolean(accessToken),
  });

  const inventoryQuery = useQuery({
    queryKey: ['inventory', 'list', stockStatus],
    queryFn: () => inventoryApi.list(accessToken, { stock_status: stockStatus || undefined, limit: 50 }),
    enabled: Boolean(accessToken),
  });

  const alerts = alertsQuery.data ?? [];

  return (
    <div>
      {alerts.length > 0 ? (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="mb-3 text-sm font-semibold text-amber-800">{alerts.length} parts need reordering</p>
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium uppercase text-amber-700">
                <th className="py-1.5 pr-4">Part</th>
                <th className="py-1.5 pr-4">Available</th>
                <th className="py-1.5 pr-4">Threshold</th>
                <th className="py-1.5 pr-4">Severity</th>
                <th className="py-1.5 pr-4">Supplier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-100">
              {alerts.map((alert) => (
                <tr key={alert.part_id}>
                  <td className="py-1.5 pr-4 font-medium text-gray-900">{alert.name}</td>
                  <td className="py-1.5 pr-4 text-gray-700">{alert.quantity_available}</td>
                  <td className="py-1.5 pr-4 text-gray-700">{alert.reorder_threshold}</td>
                  <td className="py-1.5 pr-4">
                    <Badge className={SEVERITY_META[alert.shortage_severity]?.badge ?? 'bg-gray-100 text-gray-700'}>
                      {SEVERITY_META[alert.shortage_severity]?.label ?? alert.shortage_severity}
                    </Badge>
                  </td>
                  <td className="py-1.5 pr-4 text-gray-700">{alert.supplier_name ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !alertsQuery.isLoading && <div className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800">All stock levels healthy</div>
      )}

      <div className="mb-4 flex items-center gap-3">
        <p className="text-xs font-medium uppercase text-gray-500">Filter</p>
        <select
          value={stockStatus}
          onChange={(event) => setStockStatus(event.target.value as StockStatus | '')}
          className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All statuses</option>
          {(Object.keys(STOCK_STATUS_META) as StockStatus[]).map((status) => (
            <option key={status} value={status}>
              {STOCK_STATUS_META[status].label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Part</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Location</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Available</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Reserved</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Damaged</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Status</th>
                {canAdjust && <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {inventoryQuery.isLoading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    {Array.from({ length: canAdjust ? 7 : 6 }).map((__, cell) => (
                      <td key={cell} className="px-4 py-4">
                        <div className="h-4 animate-pulse rounded bg-gray-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {!inventoryQuery.isLoading && (inventoryQuery.data?.data.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={canAdjust ? 7 : 6} className="px-4 py-10 text-center text-sm text-gray-500">
                    No inventory records found
                  </td>
                </tr>
              )}

              {!inventoryQuery.isLoading &&
                inventoryQuery.data?.data.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-4 text-sm">
                      <p className="font-medium text-gray-900">{row.part?.name ?? '—'}</p>
                      <p className="text-xs text-gray-500">{row.part?.part_number ?? '—'}</p>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-700">{row.location_name ?? row.location_id.slice(0, 8)}</td>
                    <td className="px-4 py-4 text-sm text-gray-700">{row.quantity_available}</td>
                    <td className="px-4 py-4 text-sm text-gray-700">{row.quantity_reserved}</td>
                    <td className="px-4 py-4 text-sm text-gray-700">{row.quantity_damaged}</td>
                    <td className="px-4 py-4">
                      <Badge className={STOCK_STATUS_META[row.stock_status].badge}>{STOCK_STATUS_META[row.stock_status].label}</Badge>
                    </td>
                    {canAdjust && (
                      <td className="px-4 py-4 text-sm">
                        <button type="button" onClick={() => setAdjustTarget(row)} className="text-blue-600 hover:text-blue-700">
                          Adjust
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {adjustTarget && (
        <AdjustStockModal
          accessToken={accessToken}
          row={adjustTarget}
          onClose={() => setAdjustTarget(null)}
        />
      )}
    </div>
  );
}
