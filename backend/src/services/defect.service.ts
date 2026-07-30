import db from '../config/database';
import { resolvePhotoUrls, uploadPhoto } from '../config/s3';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import {
  CreateDefectInput,
  Defect,
  DefectPhotoUpload,
  DefectSeverity,
  DefectStatus,
  ListDefectsParams,
  Pagination,
  SeverityDisplay,
  UpdateDefectInput,
} from '../types/defect';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'defect.service' });

const SEVERITY_COLORS: Record<DefectSeverity, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#f59e0b',
  low: '#64748b',
};

// A defect is "closed" once resolved; "merged" folds it into a duplicate. Both are terminal.
const ALLOWED_STATUS_TRANSITIONS: Record<DefectStatus, DefectStatus[]> = {
  open: ['merged', 'closed'],
  merged: [],
  closed: [],
};

const ALLOWED_SORT_FIELDS = ['created_at', 'severity', 'status'] as const;
type DefectSortField = (typeof ALLOWED_SORT_FIELDS)[number];

// severity has no natural alphabetical order that matches its urgency, so rank it explicitly.
const SEVERITY_RANK_SQL = "CASE severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applySort(query: any, sortBy: DefectSortField, sortOrder: 'asc' | 'desc') {
  if (sortBy === 'severity') {
    return query.orderByRaw(`${SEVERITY_RANK_SQL} ${sortOrder}`);
  }
  return query.orderBy(sortBy, sortOrder);
}

function attachSeverity<T extends { severity: DefectSeverity }>(defect: T): T & { severityDisplay: SeverityDisplay } {
  return { ...defect, severityDisplay: { code: defect.severity, color: SEVERITY_COLORS[defect.severity] } };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyDefectFilters(query: any, params: ListDefectsParams) {
  query = query.where({ organization_id: params.organizationId });

  if (params.status) query = query.andWhere({ status: params.status });
  if (params.severity) query = query.andWhere({ severity: params.severity });
  if (params.assetId) query = query.andWhere({ asset_id: params.assetId });
  if (params.reportedBy) query = query.andWhere({ reported_by: params.reportedBy });
  if (params.search) {
    const term = `%${params.search}%`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query = query.andWhere((builder: any) => {
      builder
        .whereILike('title', term)
        .orWhereILike('description', term)
        .orWhereIn('asset_id', db('assets').where({ organization_id: params.organizationId }).whereILike('code', term).select('id'));
    });
  }

  return query;
}

async function assertAssetInOrganization(organizationId: string, assetId: string): Promise<void> {
  const asset = await db('assets').where({ organization_id: organizationId, id: assetId }).whereNull('deleted_at').first();
  if (!asset) {
    throw new AppError('Asset not found', 404);
  }
}

async function uploadDefectPhotos(organizationId: string, photos: DefectPhotoUpload[]): Promise<string[]> {
  try {
    return await Promise.all(photos.map((photo) => uploadPhoto(organizationId, 'defects', photo)));
  } catch (err) {
    log.error({ err, organizationId }, 'Defect photo upload to S3 failed');
    throw new AppError('Failed to upload defect photos', 502);
  }
}

export async function createDefect(organizationId: string, userId: string, input: CreateDefectInput): Promise<Defect> {
  await assertAssetInOrganization(organizationId, input.asset_id);

  const photoUrls = input.photos?.length ? await uploadDefectPhotos(organizationId, input.photos) : [];

  const [defect] = await db('defects')
    .insert({
      organization_id: organizationId,
      asset_id: input.asset_id,
      reported_by: userId,
      title: input.title,
      description: input.description ?? null,
      initial_diagnosis: input.initial_diagnosis ?? null,
      severity: input.severity,
      status: 'open',
      // knex/pg serialize a bare JS array as a Postgres array literal ({a,b}), which
      // isn't valid JSON for a jsonb column — stringify explicitly so it round-trips.
      photo_urls: JSON.stringify(photoUrls),
    })
    .returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'defect',
    ip_address: getClientIp() ?? null,
    entity_id: defect.id,
    action: 'create',
    before_state: null,
    after_state: defect,
  });

  log.info({ defectId: defect.id, organizationId, photoCount: photoUrls.length }, 'Defect reported');

  return attachSeverity(defect) as unknown as Defect;
}

export async function getDefects(organizationId: string, filters: Omit<ListDefectsParams, 'organizationId'> = {}) {
  const params: ListDefectsParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
  const sortOrder = params.sortOrder === 'asc' ? 'asc' : 'desc';
  const sortBy: DefectSortField = ALLOWED_SORT_FIELDS.includes(params.sortBy as DefectSortField) ? (params.sortBy as DefectSortField) : 'created_at';

  const countRow = await applyDefectFilters(db('defects'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applySort(applyDefectFilters(db('defects'), params), sortBy, sortOrder)
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reporterIds = [...new Set(rows.map((row: any) => row.reported_by).filter(Boolean))] as string[];
  const reporters = reporterIds.length
    ? await db('users').whereIn('id', reporterIds).select('id', 'first_name', 'last_name')
    : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reportersById = new Map(reporters.map((reporter: any) => [reporter.id, reporter]));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const assetIds = [...new Set(rows.map((row: any) => row.asset_id).filter(Boolean))] as string[];
  const assets = assetIds.length ? await db('assets').whereIn('id', assetIds).select('id', 'code', 'name', 'asset_type', 'status') : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const assetsById = new Map(assets.map((asset: any) => [asset.id, asset]));

  const data = rows.map((row: Record<string, unknown>) => ({
    ...attachSeverity(row as { severity: DefectSeverity }),
    reporter: row.reported_by ? reportersById.get(row.reported_by as string) ?? null : null,
    asset: assetsById.get(row.asset_id as string) ?? null,
  }));

  return { data, pagination };
}

export async function getDefectById(organizationId: string, defectId: string) {
  const defect = await db('defects').where({ organization_id: organizationId, id: defectId }).first();
  if (!defect) {
    throw new AppError('Defect not found', 404);
  }

  const [asset, reporter, auditTrail, linkedCase] = await Promise.all([
    db('assets').where({ id: defect.asset_id }).select('id', 'code', 'name', 'asset_type', 'status').first(),
    defect.reported_by
      ? db('users').where({ id: defect.reported_by }).select('id', 'first_name', 'last_name', 'email').first()
      : Promise.resolve(null),
    db('audit_log').where({ organization_id: organizationId, entity_type: 'defect', entity_id: defectId }).orderBy('created_at', 'asc'),
    db('maintenance_cases').where({ organization_id: organizationId, defect_id: defectId }).select('id', 'case_number', 'status').first(),
  ]);

  // photo_urls stores S3 keys (the bucket is private) — sign them for the response so
  // the client contract stays "an array of usable URLs".
  const photoUrls = await resolvePhotoUrls(defect.photo_urls);

  return {
    ...attachSeverity(defect),
    photo_urls: photoUrls,
    asset: asset ?? null,
    reporter: reporter ?? null,
    case: linkedCase ?? null,
    auditTrail,
  };
}

export async function updateDefect(organizationId: string, userId: string, defectId: string, input: UpdateDefectInput): Promise<Defect> {
  const existing = await db('defects').where({ organization_id: organizationId, id: defectId }).first();
  if (!existing) {
    throw new AppError('Defect not found', 404);
  }

  if (input.status && input.status !== existing.status) {
    const allowed = ALLOWED_STATUS_TRANSITIONS[existing.status as DefectStatus] ?? [];
    if (!allowed.includes(input.status)) {
      throw new AppError(`Cannot transition defect from "${existing.status}" to "${input.status}"`, 400);
    }
    if (input.status === 'merged') {
      if (!input.merged_into_defect_id) {
        throw new AppError('merged_into_defect_id is required when merging a defect', 400);
      }
      const target = await db('defects').where({ organization_id: organizationId, id: input.merged_into_defect_id }).first();
      if (!target) {
        throw new AppError('Target defect for merge not found', 404);
      }
    }
  }

  const updatePayload: Record<string, unknown> = { updated_at: new Date() };
  if (input.status !== undefined) updatePayload.status = input.status;
  if (input.initial_diagnosis !== undefined) updatePayload.initial_diagnosis = input.initial_diagnosis;
  if (input.merged_into_defect_id !== undefined) updatePayload.merged_into_defect_id = input.merged_into_defect_id;

  const [updated] = await db('defects').where({ id: defectId }).update(updatePayload).returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'defect',
    ip_address: getClientIp() ?? null,
    entity_id: defectId,
    action: 'update',
    before_state: existing,
    after_state: updated,
  });

  log.info({ defectId, organizationId, status: updated.status }, 'Defect updated');

  return attachSeverity(updated) as unknown as Defect;
}

export async function linkDefectToCase(organizationId: string, userId: string, defectId: string, caseId: string) {
  const defect = await db('defects').where({ organization_id: organizationId, id: defectId }).first();
  if (!defect) {
    throw new AppError('Defect not found', 404);
  }

  const maintenanceCase = await db('maintenance_cases').where({ organization_id: organizationId, id: caseId }).first();
  if (!maintenanceCase) {
    throw new AppError('Case not found', 404);
  }

  const [updatedCase] = await db('maintenance_cases').where({ id: caseId }).update({ defect_id: defectId, updated_at: new Date() }).returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'defect',
    ip_address: getClientIp() ?? null,
    entity_id: defectId,
    action: 'link_case',
    before_state: { case_id: maintenanceCase.defect_id ? caseId : null },
    after_state: { case_id: caseId },
  });

  log.info({ defectId, caseId, organizationId }, 'Defect linked to case');

  return { ...attachSeverity(defect), case: updatedCase };
}
