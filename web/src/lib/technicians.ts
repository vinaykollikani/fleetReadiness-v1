import type { SkillProficiency, TechnicianStatus } from '@/types/technician';

export const TECHNICIAN_STATUS_META: Record<TechnicianStatus, { label: string; badge: string; dot: string }> = {
  available: { label: 'Available', badge: 'bg-green-100 text-green-800', dot: 'bg-green-500' },
  busy: { label: 'Busy', badge: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500' },
  on_leave: { label: 'On Leave', badge: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' },
  inactive: { label: 'Inactive', badge: 'bg-gray-100 text-gray-500', dot: 'bg-gray-400' },
};

export const TECHNICIAN_STATUS_OPTIONS: TechnicianStatus[] = ['available', 'busy', 'on_leave', 'inactive'];

export const SKILL_PROFICIENCY_META: Record<SkillProficiency, { label: string; badge: string }> = {
  novice: { label: 'Novice', badge: 'bg-gray-100 text-gray-700' },
  intermediate: { label: 'Intermediate', badge: 'bg-blue-100 text-blue-800' },
  expert: { label: 'Expert', badge: 'bg-purple-100 text-purple-800' },
};

export const SKILL_PROFICIENCY_OPTIONS: SkillProficiency[] = ['novice', 'intermediate', 'expert'];

export function technicianInitials(name: string | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return `${first}${last}`.toUpperCase() || '?';
}

/** Days remaining until an expiry date; negative once past. */
export function daysUntil(dateStr: string): number {
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / (24 * 60 * 60 * 1000));
}

export function expiryTextClass(dateStr: string): string {
  const days = daysUntil(dateStr);
  if (days < 0) return 'text-red-600 font-medium';
  if (days <= 30) return 'text-amber-600 font-medium';
  return 'text-green-600';
}
