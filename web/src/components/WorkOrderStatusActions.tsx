import { useState } from 'react';
import { ALLOWED_WORK_ORDER_TRANSITIONS } from '@/lib/workOrders';
import type { WorkOrderStatus } from '@/types/workOrder';

type Tone = 'primary' | 'neutral' | 'success';

const TRANSITION_META: Partial<Record<string, { label: string; tone: Tone }>> = {
  'assigned:acknowledged': { label: 'Acknowledge ✓', tone: 'primary' },
  'acknowledged:in_progress': { label: 'Start Work →', tone: 'primary' },
  'in_progress:paused': { label: 'Pause', tone: 'neutral' },
  'in_progress:completed': { label: 'Mark Complete ✓', tone: 'success' },
  'paused:in_progress': { label: 'Resume →', tone: 'primary' },
};

const TONE_CLASS: Record<Tone, string> = {
  primary: 'bg-blue-600 hover:bg-blue-700 text-white',
  neutral: 'border border-gray-300 text-gray-700 hover:bg-gray-50',
  success: 'bg-green-600 hover:bg-green-700 text-white',
};

interface WorkOrderStatusActionsProps {
  status: WorkOrderStatus;
  selected: WorkOrderStatus | null;
  onSelect: (status: WorkOrderStatus | null) => void;
}

export default function WorkOrderStatusActions({ status, selected, onSelect }: WorkOrderStatusActionsProps) {
  const allowed = ALLOWED_WORK_ORDER_TRANSITIONS[status] ?? [];

  if (allowed.length === 0) {
    return <p className="text-sm font-medium text-green-700">Completed ✓</p>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {allowed.map((nextStatus) => {
        const meta = TRANSITION_META[`${status}:${nextStatus}`] ?? { label: nextStatus, tone: 'neutral' as Tone };
        const isSelected = selected === nextStatus;
        return (
          <button
            key={nextStatus}
            type="button"
            onClick={() => onSelect(isSelected ? null : nextStatus)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${TONE_CLASS[meta.tone]} ${
              isSelected ? 'ring-2 ring-offset-1 ring-blue-500' : ''
            }`}
          >
            {meta.label}
          </button>
        );
      })}
    </div>
  );
}
