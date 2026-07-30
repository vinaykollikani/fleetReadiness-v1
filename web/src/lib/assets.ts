import type { AssetStatus, AssetType } from '@/types/asset';

export const ASSET_STATUS_META: Record<AssetStatus, { label: string; badge: string; readiness: 'ready' | 'caution' | 'down' }> = {
  active: { label: 'Ready', badge: 'bg-green-100 text-green-800', readiness: 'ready' },
  new: { label: 'New', badge: 'bg-amber-100 text-amber-800', readiness: 'caution' },
  maintenance: { label: 'In Maintenance', badge: 'bg-amber-100 text-amber-800', readiness: 'caution' },
  retired: { label: 'Retired', badge: 'bg-red-100 text-red-800', readiness: 'down' },
};

export const ASSET_STATUS_OPTIONS: AssetStatus[] = ['new', 'active', 'maintenance', 'retired'];

export const ASSET_TYPE_META: Record<AssetType, string> = {
  drone: 'Drone',
  vehicle: 'Vehicle',
  generator: 'Generator',
  comms: 'Comms',
  other: 'Other',
};

export const ASSET_TYPE_OPTIONS: AssetType[] = ['drone', 'vehicle', 'generator', 'comms', 'other'];

export function readinessDotClass(code: 'ready' | 'caution' | 'down'): string {
  if (code === 'ready') return 'bg-status-ready';
  if (code === 'caution') return 'bg-status-caution';
  return 'bg-status-down';
}
