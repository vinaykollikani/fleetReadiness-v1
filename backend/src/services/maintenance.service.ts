import db from '../config/database';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { createNotification } from './notification.service';
import {
  CaseStats,
  CaseStatus,
  CreateCaseInput,
  ListCasesParams,
  MaintenanceCase,
  Pagination,
  SlaStatus,
  UpdateCaseInput,
} from '../types/maintenance';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'maintenance.service' });

// completed/cancelled are true terminals; archived is a legacy end-state this service
// never transitions into or out of, so it's terminal here too (defensive: reject any
// attempt to move an archived case rather than silently allowing it).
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

const SLA_HOURS_BY_PRIORITY: Record<string, number> = {
  critical: 4,
  high: 24,
  medium: 72,
  low: 24 * 7,
};

// priority has no natural alphabetical order that matches urgency, so rank it explicitly
// (mirrors the equivalent severity ranking in defect.service.ts).
const PRIORITY_RANK_SQL = "CASE priority WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END";

const ALLOWED_SORT_FIELDS = ['created_at', 'sla_due_at', 'priority'] as const;
type CaseSortField = (typeof ALLOWED_SORT_FIELDS)[number];

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

export function calculateSlaDueAt(priority: string, from: Date = new Date()): Date {
  const hours = SLA_HOURS_BY_PRIORITY[priority] ?? SLA_HOURS_BY_PRIORITY.medium;
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}

export function getSlaStatus(slaDueAt: Date | string | null | undefined, now: Date = new Date()): SlaStatus {
  if (!slaDueAt) {
    return { status: 'green', label: 'On Track', hoursRemaining: Infinity };
  }
  const hoursRemaining = Math.round(((new Date(slaDueAt).getTime() - now.getTime()) / (1000 * 60 * 60)) * 100) / 100;

  if (hoursRemaining > 48) return { status: 'green', label: 'On Track', hoursRemaining };
  if (hoursRemaining > 2) return { status: 'yellow', label: 'Due Soon', hoursRemaining };
  if (hoursRemaining > 0) return { status: 'red', label: 'Overdue Soon', hoursRemaining };
  return { status: 'red', label: 'Overdue', hoursRemaining };
}

function attachSlaStatus<T extends { sla_due_at: Date | string | null }>(row: T): T & { sla_status: SlaStatus } {
  return { ...row, sla_status: getSlaStatus(row.sla_due_at) };
}

async function assertAssetInOrganization(organizationId: string, assetId: string): Promise<void> {
  const asset = await db('assets').where({ organization_id: organizationId, id: assetId }).whereNull('deleted_at').first();
  if (!asset) {
    throw new AppError('Asset not found', 404);
  }
}

async function assertDefectInOrganization(organizationId: string, defectId: string): Promise<void> {
  const defect = await db('defects').where({ organization_id: organizationId, id: defectId }).first();
  if (!defect) {
    throw new AppError('Defect not found', 404);
  }
}

/** Throws 404 if the technician doesn't belong to the org; returns the technician row otherwise. */
async function assertTechnicianInOrganization(organizationId: string, technicianId: string) {
  const technician = await db('technicians').where({ organization_id: organizationId, id: technicianId }).first();
  if (!technician) {
    throw new AppError('Technician not found', 404);
  }
  return technician;
}

async function insertCaseWithRetry(organizationId: string, payload: Record<string, unknown>): Promise<MaintenanceCase> {
  const year = new Date().getFullYear();
  const MAX_ATTEMPTS = 5;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const countRow = await db('maintenance_cases')
      .where({ organization_id: organizationId })
      .whereRaw('EXTRACT(year FROM created_at) = ?', [year])
      .count({ count: '*' })
      .first();
    const sequence = Number(countRow?.count ?? 0) + attempt;
    const caseNumber = `MAINT-${year}-${String(sequence).padStart(6, '0')}`;

    try {
      const [created] = await db('maintenance_cases')
        .insert({ ...payload, case_number: caseNumber })
        .returning('*');
      return created;
    } catch (err) {
      if (isUniqueViolation(err) && attempt < MAX_ATTEMPTS) {
        continue;
      }
      throw err;
    }
  }

  throw new AppError('Failed to generate a unique case number, please retry', 500);
}

export async function createCase(organizationId: string, userId: string, input: CreateCaseInput): Promise<MaintenanceCase & { sla_status: SlaStatus }> {
  await assertAssetInOrganization(organizationId, input.asset_id);
  if (input.defect_id) {
    await assertDefectInOrganization(organizationId, input.defect_id);
  }

  const slaDueAt = calculateSlaDueAt(input.priority);

  const created = await insertCaseWithRetry(organizationId, {
    organization_id: organizationId,
    asset_id: input.asset_id,
    defect_id: input.defect_id ?? null,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority,
    status: 'open',
    created_by: userId,
    sla_due_at: slaDueAt,
  });

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'case',
    ip_address: getClientIp() ?? null,
    entity_id: created.id,
    action: 'case_created',
    before_state: null,
    after_state: created,
  });

  log.info({ caseId: created.id, organizationId, caseNumber: created.case_number }, 'Maintenance case created');

  return attachSlaStatus(created);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applySort(query: any, sortBy: CaseSortField, sortOrder: 'asc' | 'desc') {
  if (sortBy === 'priority') {
    return query.orderByRaw(`${PRIORITY_RANK_SQL} ${sortOrder}`);
  }
  return query.orderBy(sortBy, sortOrder);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyCaseFilters(query: any, params: ListCasesParams) {
  query = query.where({ organization_id: params.organizationId });

  if (params.status) query = query.andWhere({ status: params.status });
  if (params.priority) query = query.andWhere({ priority: params.priority });
  if (params.assetId) query = query.andWhere({ asset_id: params.assetId });
  if (params.assignedTo) query = query.andWhere({ assigned_technician_id: params.assignedTo });

  // SLA color banding only applies to cases still in flight — a completed/cancelled
  // case has no meaningful "on track / due soon / overdue" reading.
  if (params.slaStatus === 'overdue') {
    query = query.andWhere('sla_due_at', '<=', db.raw("NOW() + INTERVAL '2 hours'")).whereNotIn('status', ['completed', 'cancelled', 'archived']);
  } else if (params.slaStatus === 'due_soon') {
    query = query
      .andWhere('sla_due_at', '>', db.raw("NOW() + INTERVAL '2 hours'"))
      .andWhere('sla_due_at', '<=', db.raw("NOW() + INTERVAL '48 hours'"))
      .whereNotIn('status', ['completed', 'cancelled', 'archived']);
  } else if (params.slaStatus === 'on_track') {
    query = query.andWhere('sla_due_at', '>', db.raw("NOW() + INTERVAL '48 hours'")).whereNotIn('status', ['completed', 'cancelled', 'archived']);
  }

  if (params.search) {
    const term = `%${params.search}%`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query = query.andWhere((builder: any) => {
      builder
        .whereILike('title', term)
        .orWhereILike('case_number', term)
        .orWhereIn('asset_id', db('assets').where({ organization_id: params.organizationId }).whereILike('code', term).select('id'));
    });
  }

  return query;
}

export async function getCases(organizationId: string, filters: Omit<ListCasesParams, 'organizationId'> = {}) {
  const params: ListCasesParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
  const sortOrder = params.sortOrder === 'desc' ? 'desc' : 'asc';
  const sortBy: CaseSortField = ALLOWED_SORT_FIELDS.includes(params.sortBy as CaseSortField) ? (params.sortBy as CaseSortField) : 'sla_due_at';

  const countRow = await applyCaseFilters(db('maintenance_cases'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applySort(applyCaseFilters(db('maintenance_cases'), params), sortBy, sortOrder)
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const technicianIds = [...new Set(rows.map((row: any) => row.assigned_technician_id).filter(Boolean))] as string[];
  const technicians = technicianIds.length
    ? await db('technicians').whereIn('technicians.id', technicianIds).join('users', 'users.id', 'technicians.user_id').select('technicians.id', 'users.first_name', 'users.last_name')
    : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const techniciansById = new Map(technicians.map((tech: any) => [tech.id, tech]));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const assetIds = [...new Set(rows.map((row: any) => row.asset_id).filter(Boolean))] as string[];
  const assets = assetIds.length ? await db('assets').whereIn('id', assetIds).select('id', 'code', 'name') : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const assetsById = new Map(assets.map((asset: any) => [asset.id, asset]));

  const data = rows.map((row: Record<string, unknown>) => ({
    ...attachSlaStatus(row as { sla_due_at: Date | string | null }),
    assignee: row.assigned_technician_id ? techniciansById.get(row.assigned_technician_id as string) ?? null : null,
    asset: assetsById.get(row.asset_id as string) ?? null,
  }));

  return { data, pagination };
}

export async function getCaseById(organizationId: string, caseId: string) {
  const maintenanceCase = await db('maintenance_cases').where({ organization_id: organizationId, id: caseId }).first();
  if (!maintenanceCase) {
    throw new AppError('Case not found', 404);
  }

  const [asset, assigneeTechnician, createdByUser, linkedDefect, workOrders, auditTrail] = await Promise.all([
    db('assets').where({ id: maintenanceCase.asset_id }).select('id', 'code', 'name', 'asset_type', 'status').first(),
    maintenanceCase.assigned_technician_id
      ? db('technicians')
          .where({ 'technicians.id': maintenanceCase.assigned_technician_id })
          .join('users', 'users.id', 'technicians.user_id')
          .select('technicians.id', 'users.first_name', 'users.last_name', 'users.email')
          .first()
      : Promise.resolve(null),
    maintenanceCase.created_by
      ? db('users').where({ id: maintenanceCase.created_by }).select('id', 'first_name', 'last_name').first()
      : Promise.resolve(null),
    maintenanceCase.defect_id
      ? db('defects').where({ id: maintenanceCase.defect_id }).select('id', 'title', 'severity', 'status').first()
      : Promise.resolve(null),
    db('work_orders').where({ organization_id: organizationId, maintenance_case_id: caseId }),
    db('audit_log')
      .where({ organization_id: organizationId, entity_type: 'case', entity_id: caseId })
      .orderBy('created_at', 'desc')
      .limit(20),
  ]);

  return {
    ...attachSlaStatus(maintenanceCase),
    asset: asset ?? null,
    assignee: assigneeTechnician ?? null,
    createdBy: createdByUser ?? null,
    defect: linkedDefect ?? null,
    workOrders,
    auditTrail,
  };
}

export async function updateCase(organizationId: string, userId: string, caseId: string, input: UpdateCaseInput): Promise<MaintenanceCase & { sla_status: SlaStatus }> {
  const existing = await db('maintenance_cases').where({ organization_id: organizationId, id: caseId }).first();
  if (!existing) {
    throw new AppError('Case not found', 404);
  }

  if (input.status && input.status !== existing.status) {
    const allowed = ALLOWED_CASE_TRANSITIONS[existing.status as CaseStatus] ?? [];
    if (!allowed.includes(input.status)) {
      throw new AppError(`Invalid transition: ${existing.status} → ${input.status}`, 409);
    }
    if (input.status === 'assigned' && !(input.assigned_to ?? existing.assigned_technician_id)) {
      throw new AppError('assigned_to is required to transition a case to "assigned"', 400);
    }
  }

  if (input.assigned_to) {
    await assertTechnicianInOrganization(organizationId, input.assigned_to);
  }

  const updatePayload: Record<string, unknown> = { updated_at: new Date() };
  if (input.status !== undefined) updatePayload.status = input.status;
  // Stamped once, on the transition into 'completed', so later edits can't move it.
  if (input.status === 'completed' && existing.status !== 'completed') {
    updatePayload.completed_at = new Date();
  }
  if (input.assigned_to !== undefined) updatePayload.assigned_technician_id = input.assigned_to;
  if (input.priority !== undefined) updatePayload.priority = input.priority;
  if (input.title !== undefined) updatePayload.title = input.title;
  if (input.description !== undefined) updatePayload.description = input.description;

  const [updated] = await db('maintenance_cases').where({ id: caseId }).update(updatePayload).returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'case',
    ip_address: getClientIp() ?? null,
    entity_id: caseId,
    action: 'case_updated',
    before_state: existing,
    after_state: updated,
  });

  log.info({ caseId, organizationId, status: updated.status }, 'Maintenance case updated');

  if (input.status === 'assigned' && updated.assigned_technician_id) {
    const [technician, asset] = await Promise.all([
      db('technicians').where({ id: updated.assigned_technician_id }).first(),
      db('assets').where({ id: updated.asset_id }).select('name').first(),
    ]);
    // notifications.user_id points at a user, but a case's assignee is a technician id
    // (see the assigned_to convention) — resolve the technician's linked user first.
    if (technician) {
      await createNotification(db, {
        organizationId,
        userId: technician.user_id,
        title: `New case assigned: ${updated.case_number}`,
        body: `${asset?.name ?? 'Unknown asset'} - ${updated.title ?? updated.case_number} (Priority: ${updated.priority})`,
        type: 'case_assigned',
        entityType: 'case',
        entityId: updated.id,
        priority: updated.priority,
        slaDueAt: updated.sla_due_at,
      });
    }
  }

  return attachSlaStatus(updated);
}

/**
 * Force-advances a case to 'inspection' as a side effect of its work order completing.
 * Bypasses the normal transition guard (this is a system-triggered cascade, not a user
 * request) but still writes an audit_log entry, per the same audit requirement as any
 * other case update.
 */
export async function forceCaseToInspection(organizationId: string, userId: string, caseId: string): Promise<void> {
  const existing = await db('maintenance_cases').where({ organization_id: organizationId, id: caseId }).first();
  if (!existing) {
    return;
  }

  const [updated] = await db('maintenance_cases')
    .where({ id: caseId })
    .update({ status: 'inspection', updated_at: new Date() })
    .returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'case',
    ip_address: getClientIp() ?? null,
    entity_id: caseId,
    action: 'case_updated',
    before_state: existing,
    after_state: updated,
  });

  log.info({ caseId, organizationId }, 'Case auto-advanced to inspection on work order completion');
}

export async function getCaseStats(organizationId: string): Promise<CaseStats> {
  const [totalRow, statusRows, priorityRows, overdueRow, dueSoonRow, avgResolutionRow] = await Promise.all([
    db('maintenance_cases').where({ organization_id: organizationId }).count({ count: '*' }).first(),
    db('maintenance_cases').where({ organization_id: organizationId }).select('status').count({ count: '*' }).groupBy('status'),
    db('maintenance_cases').where({ organization_id: organizationId }).select('priority').count({ count: '*' }).groupBy('priority'),
    db('maintenance_cases')
      .where({ organization_id: organizationId })
      .whereNotIn('status', ['completed', 'cancelled'])
      .andWhere('sla_due_at', '<', db.raw('NOW()'))
      .count({ count: '*' })
      .first(),
    db('maintenance_cases')
      .where({ organization_id: organizationId })
      .whereNotIn('status', ['completed', 'cancelled'])
      .andWhere('sla_due_at', '>=', db.raw('NOW()'))
      .andWhere('sla_due_at', '<=', db.raw("NOW() + INTERVAL '2 hours'"))
      .count({ count: '*' })
      .first(),
    db('maintenance_cases')
      .where({ organization_id: organizationId, status: 'completed' })
      .whereNotNull('completed_at')
      // completed_at is stamped once on the transition into 'completed' (migration 007),
      // so unlike updated_at it isn't disturbed by later edits to the case.
      .avg({ avgHours: db.raw('EXTRACT(epoch FROM (completed_at - created_at)) / 3600') })
      .first(),
  ]);

  const statuses: CaseStatus[] = ['open', 'assigned', 'in_progress', 'inspection', 'completed', 'archived', 'on_hold', 'cancelled'];
  const priorities: Array<'critical' | 'high' | 'medium' | 'low'> = ['critical', 'high', 'medium', 'low'];

  const by_status = Object.fromEntries(statuses.map((status) => [status, 0])) as CaseStats['by_status'];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  statusRows.forEach((row: any) => {
    by_status[row.status as CaseStatus] = Number(row.count);
  });

  const by_priority = Object.fromEntries(priorities.map((priority) => [priority, 0])) as CaseStats['by_priority'];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  priorityRows.forEach((row: any) => {
    by_priority[row.priority as 'critical' | 'high' | 'medium' | 'low'] = Number(row.count);
  });

  return {
    total: Number(totalRow?.count ?? 0),
    by_status,
    by_priority,
    overdue: Number(overdueRow?.count ?? 0),
    due_soon: Number(dueSoonRow?.count ?? 0),
    avg_resolution_hours: avgResolutionRow?.avgHours != null ? Number(avgResolutionRow.avgHours) : null,
  };
}
