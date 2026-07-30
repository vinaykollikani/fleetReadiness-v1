import type { WorkOrderStatus } from '@/types/workOrder';
import { CASE_PRIORITY_META, CASE_PRIORITY_OPTIONS } from './cases';

export const WORK_ORDER_STATUS_META: Record<WorkOrderStatus, { label: string; badge: string }> = {
  assigned: { label: 'Assigned', badge: 'bg-blue-100 text-blue-800' },
  acknowledged: { label: 'Acknowledged', badge: 'bg-indigo-100 text-indigo-800' },
  in_progress: { label: 'In Progress', badge: 'bg-purple-100 text-purple-800' },
  paused: { label: 'Paused', badge: 'bg-amber-100 text-amber-800' },
  completed: { label: 'Completed', badge: 'bg-green-100 text-green-800' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-100 text-gray-400 line-through' },
};

export const WORK_ORDER_STATUS_OPTIONS: WorkOrderStatus[] = ['assigned', 'acknowledged', 'in_progress', 'paused', 'completed'];

// Work order priority uses the same 4 values/colors as case priority.
export const WORK_ORDER_PRIORITY_META = CASE_PRIORITY_META;
export const WORK_ORDER_PRIORITY_OPTIONS = CASE_PRIORITY_OPTIONS;

// Mirrors backend/src/services/workOrder.service.ts ALLOWED_WORK_ORDER_TRANSITIONS exactly.
export const ALLOWED_WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  assigned: ['acknowledged'],
  acknowledged: ['in_progress'],
  in_progress: ['paused', 'completed'],
  paused: ['in_progress'],
  completed: [],
  cancelled: [],
};
