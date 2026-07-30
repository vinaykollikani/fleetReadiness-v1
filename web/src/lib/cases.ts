import type { CasePriority, CaseStatus } from '@/types/case';

export const CASE_STATUS_META: Record<CaseStatus, { label: string; badge: string }> = {
  open: { label: 'Open', badge: 'bg-blue-100 text-blue-800' },
  assigned: { label: 'Assigned', badge: 'bg-indigo-100 text-indigo-800' },
  in_progress: { label: 'In Progress', badge: 'bg-purple-100 text-purple-800' },
  inspection: { label: 'Inspection', badge: 'bg-teal-100 text-teal-800' },
  completed: { label: 'Completed', badge: 'bg-green-100 text-green-800' },
  on_hold: { label: 'On Hold', badge: 'bg-gray-100 text-gray-600' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-100 text-gray-400 line-through' },
  archived: { label: 'Archived', badge: 'bg-gray-100 text-gray-400' },
};

export const CASE_PRIORITY_META: Record<CasePriority, { label: string; badge: string; description: string }> = {
  critical: { label: 'Critical', badge: 'bg-red-100 text-red-800', description: 'Safety risk, immediate action' },
  high: { label: 'High', badge: 'bg-orange-100 text-orange-800', description: 'Major impact, urgent' },
  medium: { label: 'Medium', badge: 'bg-amber-100 text-amber-800', description: 'Noticeable issue, workaround exists' },
  low: { label: 'Low', badge: 'bg-gray-100 text-gray-600', description: 'Minor, non-urgent' },
};

export const CASE_STATUS_OPTIONS: CaseStatus[] = ['open', 'assigned', 'in_progress', 'inspection', 'completed', 'on_hold', 'cancelled'];
export const CASE_PRIORITY_OPTIONS: CasePriority[] = ['critical', 'high', 'medium', 'low'];

// Mirrors backend/src/services/maintenance.service.ts ALLOWED_CASE_TRANSITIONS exactly.
export const ALLOWED_CASE_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  open: ['assigned', 'on_hold', 'cancelled'],
  assigned: ['in_progress', 'on_hold', 'cancelled'],
  on_hold: ['open', 'assigned'],
  in_progress: ['inspection', 'on_hold', 'cancelled'],
  inspection: ['completed', 'open'],
  completed: [],
  cancelled: [],
  archived: [],
};

// SLA hours per priority, mirroring backend/src/services/maintenance.service.ts calculateSlaDueAt.
const SLA_HOURS_BY_PRIORITY: Record<CasePriority, number> = {
  critical: 4,
  high: 24,
  medium: 72,
  low: 24 * 7,
};

export function calculateSlaDueAt(priority: CasePriority, from: Date = new Date()): Date {
  return new Date(from.getTime() + SLA_HOURS_BY_PRIORITY[priority] * 60 * 60 * 1000);
}

export function formatSlaDeadline(dateStr: string): string {
  return new Date(dateStr).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const SLA_TEXT_CLASS: Record<'green' | 'yellow' | 'red', string> = {
  green: 'text-gray-500',
  yellow: 'text-amber-600',
  red: 'text-red-600 font-semibold',
};

export function slaTextClass(status: 'green' | 'yellow' | 'red'): string {
  return SLA_TEXT_CLASS[status];
}

/** Formats an SLA row per DESIGN spec: overdue -> "X hrs overdue", due soon -> "Due in X hrs", on track -> "Due {date}". */
export function formatSlaText(slaDueAt: string | null, status: 'green' | 'yellow' | 'red', hoursRemaining: number): string {
  if (!slaDueAt) return '—';
  if (hoursRemaining <= 0) return `${Math.round(Math.abs(hoursRemaining))} hrs overdue`;
  if (status === 'green') return `Due ${formatSlaDeadline(slaDueAt)}`;
  return `Due in ${Math.round(hoursRemaining)} hrs`;
}
