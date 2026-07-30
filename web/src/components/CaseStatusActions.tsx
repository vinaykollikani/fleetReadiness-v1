import { useState } from 'react';
import { ALLOWED_CASE_TRANSITIONS } from '@/lib/cases';
import TechnicianSelector from './TechnicianSelector';
import type { CaseStatus } from '@/types/case';

type Tone = 'primary' | 'neutral' | 'danger' | 'success';

const TRANSITION_META: Partial<Record<string, { label: string; tone: Tone }>> = {
  'open:assigned': { label: 'Assign →', tone: 'primary' },
  'open:on_hold': { label: 'Put On Hold', tone: 'neutral' },
  'open:cancelled': { label: 'Cancel', tone: 'danger' },
  'assigned:in_progress': { label: 'Start Work →', tone: 'primary' },
  'assigned:on_hold': { label: 'Put On Hold', tone: 'neutral' },
  'assigned:cancelled': { label: 'Cancel', tone: 'danger' },
  'on_hold:open': { label: 'Resume →', tone: 'primary' },
  'on_hold:assigned': { label: 'Resume & Assign →', tone: 'primary' },
  'in_progress:inspection': { label: 'Submit for Inspection →', tone: 'primary' },
  'in_progress:on_hold': { label: 'Pause', tone: 'neutral' },
  'in_progress:cancelled': { label: 'Cancel', tone: 'danger' },
  'inspection:completed': { label: 'Mark Complete ✓', tone: 'success' },
  'inspection:open': { label: 'Send Back to Open', tone: 'neutral' },
};

const TONE_CLASS: Record<Tone, string> = {
  primary: 'bg-blue-600 hover:bg-blue-700 text-white',
  neutral: 'border border-gray-300 text-gray-700 hover:bg-gray-50',
  danger: 'border border-red-300 text-red-700 hover:bg-red-50',
  success: 'bg-green-600 hover:bg-green-700 text-white',
};

const SELECTED_RING = 'ring-2 ring-offset-1 ring-blue-500';

interface CaseStatusActionsProps {
  accessToken: string;
  status: CaseStatus;
  requiredSkill?: string;
  currentAssigneeId?: string | null;
  isSubmitting: boolean;
  onUpdate: (payload: { status: CaseStatus; assignedTo?: string }) => void;
}

export default function CaseStatusActions({ accessToken, status, requiredSkill, currentAssigneeId, isSubmitting, onUpdate }: CaseStatusActionsProps) {
  const [pendingStatus, setPendingStatus] = useState<CaseStatus | null>(null);
  const [pendingTechnicianId, setPendingTechnicianId] = useState<string | null>(currentAssigneeId ?? null);

  const allowed = ALLOWED_CASE_TRANSITIONS[status] ?? [];

  if (allowed.length === 0) {
    return <p className="text-sm text-gray-500">This case is in a final state and cannot be changed.</p>;
  }

  const needsAssignee = pendingStatus === 'assigned';
  const canConfirm = pendingStatus !== null && (!needsAssignee || Boolean(pendingTechnicianId));

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {allowed.map((nextStatus) => {
          const meta = TRANSITION_META[`${status}:${nextStatus}`] ?? { label: nextStatus, tone: 'neutral' as Tone };
          const selected = pendingStatus === nextStatus;
          return (
            <button
              key={nextStatus}
              type="button"
              onClick={() => setPendingStatus((current) => (current === nextStatus ? null : nextStatus))}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${TONE_CLASS[meta.tone]} ${selected ? SELECTED_RING : ''}`}
            >
              {meta.label}
            </button>
          );
        })}
      </div>

      {needsAssignee && (
        <div className="mt-4">
          <TechnicianSelector
            accessToken={accessToken}
            skillName={requiredSkill}
            value={pendingTechnicianId}
            onChange={(id) => setPendingTechnicianId(id)}
          />
        </div>
      )}

      {pendingStatus && (
        <button
          type="button"
          disabled={!canConfirm || isSubmitting}
          onClick={() => onUpdate({ status: pendingStatus, assignedTo: pendingTechnicianId ?? undefined })}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-4 py-2 rounded-lg font-medium transition text-sm"
        >
          {isSubmitting ? 'Saving…' : 'Update'}
        </button>
      )}
    </div>
  );
}
