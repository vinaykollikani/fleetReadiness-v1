import db from '../config/database';
import { resolvePhotoUrls, uploadPhoto } from '../config/s3';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { forceCaseToInspection } from './maintenance.service';
import { createNotification } from './notification.service';
import {
  CreateWorkOrderInput,
  ListWorkOrdersParams,
  Pagination,
  UpdateWorkOrderInput,
  WorkOrder,
  WorkOrderPhotoUpload,
  WorkOrderStats,
  WorkOrderStatus,
} from '../types/workOrder';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'workOrder.service' });

export const ALLOWED_WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  assigned: ['acknowledged'],
  acknowledged: ['in_progress'],
  in_progress: ['paused', 'completed'],
  paused: ['in_progress'],
  completed: [],
  cancelled: [],
};

const ALLOWED_SORT_FIELDS = ['created_at', 'status'] as const;
type WorkOrderSortField = (typeof ALLOWED_SORT_FIELDS)[number];

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

function hoursToMinutes(hours: number): number {
  return Math.round(hours * 60);
}

async function assertTechnicianInOrganization(organizationId: string, technicianId: string): Promise<void> {
  const technician = await db('technicians').where({ organization_id: organizationId, id: technicianId }).first();
  if (!technician) {
    throw new AppError('Technician not found', 404);
  }
}

/** Resolves the technician row (if any) linked to a user, scoped to the org. */
async function findTechnicianForUser(organizationId: string, userId: string) {
  return db('technicians').where({ organization_id: organizationId, user_id: userId }).first();
}

async function uploadWorkOrderPhotos(organizationId: string, photos: WorkOrderPhotoUpload[]): Promise<string[]> {
  try {
    return await Promise.all(photos.map((photo) => uploadPhoto(organizationId, 'work-orders', photo)));
  } catch (err) {
    log.error({ err, organizationId }, 'Work order photo upload to S3 failed');
    throw new AppError('Failed to upload work order photos', 502);
  }
}

async function insertWorkOrderWithRetry(organizationId: string, payload: Record<string, unknown>): Promise<WorkOrder> {
  const year = new Date().getFullYear();
  const MAX_ATTEMPTS = 5;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const countRow = await db('work_orders')
      .where({ organization_id: organizationId })
      .whereRaw('EXTRACT(year FROM created_at) = ?', [year])
      .count({ count: '*' })
      .first();
    const sequence = Number(countRow?.count ?? 0) + attempt;
    const workOrderNumber = `WO-${year}-${String(sequence).padStart(6, '0')}`;

    try {
      const [created] = await db('work_orders')
        .insert({ ...payload, work_order_number: workOrderNumber })
        .returning('*');
      return created;
    } catch (err) {
      if (isUniqueViolation(err) && attempt < MAX_ATTEMPTS) {
        continue;
      }
      throw err;
    }
  }

  throw new AppError('Failed to generate a unique work order number, please retry', 500);
}

export async function createWorkOrder(organizationId: string, userId: string, input: CreateWorkOrderInput): Promise<WorkOrder> {
  const maintenanceCase = await db('maintenance_cases').where({ organization_id: organizationId, id: input.case_id }).first();
  if (!maintenanceCase) {
    throw new AppError('Case not found', 404);
  }

  if (input.assigned_to) {
    await assertTechnicianInOrganization(organizationId, input.assigned_to);
  }

  const created = await insertWorkOrderWithRetry(organizationId, {
    organization_id: organizationId,
    maintenance_case_id: input.case_id,
    asset_id: maintenanceCase.asset_id,
    technician_id: input.assigned_to ?? null,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority,
    status: 'assigned',
    estimated_hours: input.estimated_hours ?? null,
    estimated_duration_minutes: input.estimated_hours != null ? hoursToMinutes(input.estimated_hours) : null,
    // knex/pg serialize a bare JS array as a Postgres array literal, not JSON —
    // stringify explicitly so it round-trips as valid jsonb (same as defect photo_urls).
    parts_used: JSON.stringify([]),
    photo_urls: JSON.stringify([]),
  });

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'work_order',
    ip_address: getClientIp() ?? null,
    entity_id: created.id,
    action: 'work_order_created',
    before_state: null,
    after_state: created,
  });

  log.info({ workOrderId: created.id, organizationId, workOrderNumber: created.work_order_number }, 'Work order created');

  if (input.assigned_to) {
    const [technician, asset] = await Promise.all([
      db('technicians').where({ id: input.assigned_to }).first(),
      db('assets').where({ id: created.asset_id }).select('name').first(),
    ]);
    if (technician) {
      await createNotification(db, {
        organizationId,
        userId: technician.user_id,
        title: `New work order: ${created.work_order_number}`,
        body: `${asset?.name ?? 'Unknown asset'} - ${created.title}`,
        type: 'work_order_assigned',
        entityType: 'work_order',
        entityId: created.id,
        priority: created.priority,
      });
    }
  }

  return created;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applySort(query: any, sortBy: WorkOrderSortField, sortOrder: 'asc' | 'desc') {
  return query.orderBy(sortBy, sortOrder);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyWorkOrderFilters(query: any, params: ListWorkOrdersParams, technicianFilter: string | undefined) {
  query = query.where({ organization_id: params.organizationId });

  if (params.status) query = query.andWhere({ status: params.status });
  if (params.assetId) query = query.andWhere({ asset_id: params.assetId });
  if (params.caseId) query = query.andWhere({ maintenance_case_id: params.caseId });
  if (technicianFilter) query = query.andWhere({ technician_id: technicianFilter });
  if (params.search) {
    const term = `%${params.search}%`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query = query.andWhere((builder: any) => {
      builder.whereILike('title', term).orWhereILike('description', term).orWhereILike('work_order_number', term);
    });
  }

  return query;
}

export async function getWorkOrders(organizationId: string, filters: Omit<ListWorkOrdersParams, 'organizationId'> = {}) {
  const params: ListWorkOrdersParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
  const sortOrder = params.sortOrder === 'asc' ? 'asc' : 'desc';
  const sortBy: WorkOrderSortField = ALLOWED_SORT_FIELDS.includes(params.sortBy as WorkOrderSortField) ? (params.sortBy as WorkOrderSortField) : 'created_at';

  let technicianFilter = params.assignedTo;
  if (params.myOrders) {
    const technician = params.requestingUserId ? await findTechnicianForUser(organizationId, params.requestingUserId) : undefined;
    if (!technician) {
      return { data: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    technicianFilter = technician.id;
  }

  const countRow = await applyWorkOrderFilters(db('work_orders'), params, technicianFilter).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applySort(applyWorkOrderFilters(db('work_orders'), params, technicianFilter), sortBy, sortOrder)
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const technicianIds = [...new Set(rows.map((row: any) => row.technician_id).filter(Boolean))] as string[];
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

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const caseIds = [...new Set(rows.map((row: any) => row.maintenance_case_id).filter(Boolean))] as string[];
  const cases = caseIds.length ? await db('maintenance_cases').whereIn('id', caseIds).select('id', 'case_number') : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const casesById = new Map(cases.map((c: any) => [c.id, c]));

  const data = rows.map((row: Record<string, unknown>) => ({
    ...row,
    assignee: row.technician_id ? techniciansById.get(row.technician_id as string) ?? null : null,
    asset: assetsById.get(row.asset_id as string) ?? null,
    case: casesById.get(row.maintenance_case_id as string) ?? null,
  }));

  return { data, pagination };
}

export async function getWorkOrderById(organizationId: string, workOrderId: string) {
  const workOrder = await db('work_orders').where({ organization_id: organizationId, id: workOrderId }).first();
  if (!workOrder) {
    throw new AppError('Work order not found', 404);
  }

  const [maintenanceCase, asset, assigneeTechnician, auditTrail] = await Promise.all([
    db('maintenance_cases').where({ id: workOrder.maintenance_case_id }).select('id', 'case_number', 'status', 'sla_due_at').first(),
    db('assets').where({ id: workOrder.asset_id }).select('id', 'code', 'name', 'asset_type', 'manufacturer').first(),
    workOrder.technician_id
      ? db('technicians')
          .where({ 'technicians.id': workOrder.technician_id })
          .join('users', 'users.id', 'technicians.user_id')
          .select('technicians.id', 'users.first_name', 'users.last_name', 'users.email')
          .first()
      : Promise.resolve(null),
    db('audit_log')
      .where({ organization_id: organizationId, entity_type: 'work_order', entity_id: workOrderId })
      .orderBy('created_at', 'desc')
      .limit(20),
  ]);

  // photo_urls stores S3 keys (the bucket is private) — sign them for the response.
  const photoUrls = await resolvePhotoUrls(workOrder.photo_urls);

  return {
    ...workOrder,
    photo_urls: photoUrls,
    case: maintenanceCase ?? null,
    asset: asset ?? null,
    assignee: assigneeTechnician ?? null,
    auditTrail,
  };
}

export async function updateWorkOrder(organizationId: string, userId: string, workOrderId: string, input: UpdateWorkOrderInput): Promise<WorkOrder> {
  const existing = await db('work_orders').where({ organization_id: organizationId, id: workOrderId }).first();
  if (!existing) {
    throw new AppError('Work order not found', 404);
  }

  if (input.status && input.status !== existing.status) {
    const allowed = ALLOWED_WORK_ORDER_TRANSITIONS[existing.status as WorkOrderStatus] ?? [];
    if (!allowed.includes(input.status)) {
      throw new AppError(`Invalid transition: ${existing.status} → ${input.status}`, 409);
    }
  }

  if (input.assigned_to) {
    await assertTechnicianInOrganization(organizationId, input.assigned_to);
  }

  const updatePayload: Record<string, unknown> = { updated_at: new Date() };
  if (input.notes !== undefined) updatePayload.notes = input.notes;
  if (input.parts_used !== undefined) updatePayload.parts_used = JSON.stringify(input.parts_used);
  if (input.photo_urls !== undefined) updatePayload.photo_urls = JSON.stringify(input.photo_urls);
  if (input.assigned_to !== undefined) updatePayload.technician_id = input.assigned_to;
  if (input.priority !== undefined) updatePayload.priority = input.priority;
  if (input.estimated_hours !== undefined) {
    updatePayload.estimated_hours = input.estimated_hours;
    updatePayload.estimated_duration_minutes = hoursToMinutes(input.estimated_hours);
  }

  const now = new Date();
  const startingNow = input.status === 'in_progress' && !existing.started_at;
  if (startingNow) {
    updatePayload.started_at = now;
  }

  if (input.status === 'completed') {
    updatePayload.completed_at = now;
    const startedAt = startingNow ? now : existing.started_at;
    if (startedAt) {
      const actualHours = (now.getTime() - new Date(startedAt).getTime()) / (1000 * 60 * 60);
      updatePayload.actual_hours = Math.round(actualHours * 100) / 100;
      updatePayload.actual_duration_minutes = hoursToMinutes(actualHours);
    }
  }

  if (input.status !== undefined) updatePayload.status = input.status;

  const [updated] = await db('work_orders').where({ id: workOrderId }).update(updatePayload).returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'work_order',
    ip_address: getClientIp() ?? null,
    entity_id: workOrderId,
    action: 'work_order_updated',
    before_state: existing,
    after_state: updated,
  });

  if (input.status === 'completed') {
    await forceCaseToInspection(organizationId, userId, updated.maintenance_case_id);

    const [maintenanceCase, asset] = await Promise.all([
      db('maintenance_cases').where({ id: updated.maintenance_case_id }).select('created_by').first(),
      db('assets').where({ id: updated.asset_id }).select('name').first(),
    ]);
    // maintenance_cases.created_by is already a user id (unlike technician_id/
    // assigned_technician_id), so no technician->user lookup is needed here.
    if (maintenanceCase?.created_by) {
      await createNotification(db, {
        organizationId,
        userId: maintenanceCase.created_by,
        title: `Work order completed: ${updated.work_order_number}`,
        body: `${asset?.name ?? 'Unknown asset'} repair completed. Ready for inspection.`,
        type: 'inspection_result',
        entityType: 'work_order',
        entityId: updated.id,
      });
    }
  }

  log.info({ workOrderId, organizationId, status: updated.status }, 'Work order updated');

  return updated;
}

export async function addWorkOrderPhotos(organizationId: string, userId: string, workOrderId: string, photos: WorkOrderPhotoUpload[]): Promise<string[]> {
  const existing = await db('work_orders').where({ organization_id: organizationId, id: workOrderId }).first();
  if (!existing) {
    throw new AppError('Work order not found', 404);
  }

  const uploadedUrls = await uploadWorkOrderPhotos(organizationId, photos);
  const mergedPhotoUrls = [...(existing.photo_urls ?? []), ...uploadedUrls];

  const [updated] = await db('work_orders')
    .where({ id: workOrderId })
    .update({ photo_urls: JSON.stringify(mergedPhotoUrls), updated_at: new Date() })
    .returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'work_order',
    ip_address: getClientIp() ?? null,
    entity_id: workOrderId,
    action: 'work_order_photos_added',
    before_state: { photo_urls: existing.photo_urls },
    after_state: { photo_urls: updated.photo_urls },
  });

  log.info({ workOrderId, organizationId, photoCount: uploadedUrls.length }, 'Work order photos uploaded');

  // Stored values are S3 keys; the caller expects usable URLs.
  return resolvePhotoUrls(updated.photo_urls);
}

export async function getWorkOrderStats(organizationId: string, requestingUserId: string): Promise<WorkOrderStats> {
  const requestingTechnician = await findTechnicianForUser(organizationId, requestingUserId);

  const [totalRow, statusRows, avgCompletionRow, completedThisWeekRow, myOpenOrdersRow] = await Promise.all([
    db('work_orders').where({ organization_id: organizationId }).count({ count: '*' }).first(),
    db('work_orders').where({ organization_id: organizationId }).select('status').count({ count: '*' }).groupBy('status'),
    db('work_orders')
      .where({ organization_id: organizationId, status: 'completed' })
      // Fall back to the legacy *_duration_minutes columns for rows completed before
      // actual_hours existed, so historical data isn't excluded from the average.
      .avg({ avgHours: db.raw('COALESCE(actual_hours, actual_duration_minutes / 60.0)') })
      .first(),
    db('work_orders')
      .where({ organization_id: organizationId, status: 'completed' })
      .andWhere('completed_at', '>=', db.raw("date_trunc('week', NOW())"))
      .count({ count: '*' })
      .first(),
    requestingTechnician
      ? db('work_orders')
          .where({ organization_id: organizationId, technician_id: requestingTechnician.id })
          .whereNotIn('status', ['completed', 'cancelled'])
          .count({ count: '*' })
          .first()
      : Promise.resolve({ count: '0' }),
  ]);

  const statuses: WorkOrderStatus[] = ['assigned', 'acknowledged', 'in_progress', 'paused', 'completed', 'cancelled'];
  const by_status = Object.fromEntries(statuses.map((status) => [status, 0])) as WorkOrderStats['by_status'];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  statusRows.forEach((row: any) => {
    by_status[row.status as WorkOrderStatus] = Number(row.count);
  });

  return {
    total: Number(totalRow?.count ?? 0),
    by_status,
    avg_completion_hours: avgCompletionRow?.avgHours != null ? Number(avgCompletionRow.avgHours) : null,
    completed_this_week: Number(completedThisWeekRow?.count ?? 0),
    my_open_orders: Number(myOpenOrdersRow?.count ?? 0),
  };
}
