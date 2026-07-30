import type { DefectSeverity, DefectStatus } from '@/types/defect';

export const SEVERITY_META: Record<DefectSeverity, { label: string; description: string; badge: string; dot: string }> = {
  critical: {
    label: 'Critical',
    description: 'Asset cannot operate, safety risk',
    badge: 'bg-red-100 text-red-800',
    dot: 'bg-red-500',
  },
  high: {
    label: 'High',
    description: 'Major issue, significantly impacts operation',
    badge: 'bg-orange-100 text-orange-800',
    dot: 'bg-orange-500',
  },
  medium: {
    label: 'Medium',
    description: 'Noticeable issue, workaround available',
    badge: 'bg-amber-100 text-amber-800',
    dot: 'bg-amber-500',
  },
  low: {
    label: 'Low',
    description: 'Minor issue, cosmetic or non-urgent',
    badge: 'bg-gray-100 text-gray-600',
    dot: 'bg-gray-400',
  },
};

export const STATUS_META: Record<DefectStatus, { label: string; badge: string }> = {
  open: { label: 'Open', badge: 'bg-blue-100 text-blue-800' },
  merged: { label: 'Merged', badge: 'bg-gray-100 text-gray-700' },
  closed: { label: 'Closed', badge: 'bg-green-100 text-green-800' },
};

// Mirrors backend/src/services/defect.service.ts ALLOWED_STATUS_TRANSITIONS: both
// merged and closed are terminal, only `open` can transition.
export const ALLOWED_STATUS_TRANSITIONS: Record<DefectStatus, DefectStatus[]> = {
  open: ['merged', 'closed'],
  merged: [],
  closed: [],
};

export const SEVERITY_OPTIONS: DefectSeverity[] = ['critical', 'high', 'medium', 'low'];
export const STATUS_OPTIONS: DefectStatus[] = ['open', 'merged', 'closed'];

export function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Backend requires a `title` (max 255 chars); the form only collects a free-text
 * description, so the title is derived from it rather than shown as a separate field. */
export function deriveTitleFromDescription(description: string): string {
  const trimmed = description.trim();
  if (trimmed.length <= 255) return trimmed;
  return `${trimmed.slice(0, 252)}...`;
}
