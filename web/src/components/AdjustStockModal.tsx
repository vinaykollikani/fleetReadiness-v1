import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { inventoryApi } from '@/services/inventoryApi';
import { ApiError } from '@/services/api';
import type { AdjustmentType, InventoryRow } from '@/types/part';

interface AdjustStockModalProps {
  accessToken: string;
  row: InventoryRow;
  onClose: () => void;
}

const ADJUSTMENT_TYPE_LABELS: Record<AdjustmentType, string> = {
  add: 'Add',
  remove: 'Remove',
  damage: 'Mark Damaged',
  dispose: 'Dispose (from damaged)',
};

export default function AdjustStockModal({ accessToken, row, onClose }: AdjustStockModalProps) {
  const queryClient = useQueryClient();
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType>('add');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');

  const adjustMutation = useMutation({
    mutationFn: () =>
      inventoryApi.adjust(accessToken, {
        part_id: row.part_id,
        location_id: row.location_id,
        quantity: Number(quantity),
        adjustment_type: adjustmentType,
        notes: notes || undefined,
      }),
    onSuccess: () => {
      toast.success('Stock adjusted');
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onClose();
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to adjust stock');
    },
  });

  const quantityValid = Number(quantity) > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 px-4">
      <div className="w-full max-w-md rounded-lg bg-white shadow-lg">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">Adjust Stock</h2>
          <p className="mt-1 text-sm text-gray-500">{row.part?.name ?? row.part_id}</p>
        </div>
        <div className="space-y-4 px-6 py-4">
          <div>
            <label htmlFor="adjustment_type" className="mb-1 block text-sm font-medium text-gray-700">
              Adjustment Type
            </label>
            <select
              id="adjustment_type"
              value={adjustmentType}
              onChange={(event) => setAdjustmentType(event.target.value as AdjustmentType)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {(Object.keys(ADJUSTMENT_TYPE_LABELS) as AdjustmentType[]).map((type) => (
                <option key={type} value={type}>
                  {ADJUSTMENT_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="quantity" className="mb-1 block text-sm font-medium text-gray-700">
              Quantity
            </label>
            <input
              id="quantity"
              type="number"
              min={1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="notes" className="mb-1 block text-sm font-medium text-gray-700">
              Notes
            </label>
            <textarea
              id="notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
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
            disabled={!quantityValid || adjustMutation.isPending}
            onClick={() => adjustMutation.mutate()}
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
          >
            {adjustMutation.isPending ? 'Saving…' : 'Adjust'}
          </button>
        </div>
      </div>
    </div>
  );
}
