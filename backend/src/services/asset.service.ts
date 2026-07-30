import db from '../config/database';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'asset.service' });

export type AssetStatus = 'new' | 'active' | 'maintenance' | 'retired';
export type ReadinessCode = 'ready' | 'caution' | 'down';

export interface Readiness {
  code: ReadinessCode;
  color: string;
}

const READINESS_BY_STATUS: Record<AssetStatus, Readiness> = {
  active: { code: 'ready', color: '#10b981' },
  maintenance: { code: 'caution', color: '#f59e0b' },
  new: { code: 'caution', color: '#f59e0b' },
  retired: { code: 'down', color: '#ef4444' },
};

const ALLOWED_SORT_FIELDS = ['created_at', 'name', 'status'] as const;
type SortField = (typeof ALLOWED_SORT_FIELDS)[number];

export interface CreateAssetInput {
  code: string;
  name: string;
  asset_type: string;
  serial_number?: string;
  manufacturer?: string;
  model?: string;
  location_id?: string;
  status?: AssetStatus;
  photo_url?: string;
  purchased_at?: string;
  warranty_expires_at?: string;
  metadata?: Record<string, unknown>;
}

export interface UpdateAssetInput {
  name?: string;
  asset_type?: string;
  serial_number?: string;
  manufacturer?: string;
  model?: string;
  location_id?: string | null;
  status?: AssetStatus;
  photo_url?: string;
  purchased_at?: string;
  warranty_expires_at?: string;
  metadata?: Record<string, unknown>;
}

export interface ListAssetsParams {
  organizationId: string;
  page?: number;
  limit?: number;
  status?: AssetStatus;
  assetType?: string;
  manufacturer?: string;
  locationId?: string;
  search?: string;
  sortBy?: SortField;
  sortOrder?: 'asc' | 'desc';
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function attachReadiness<T extends { status: AssetStatus }>(asset: T): T & { readiness: Readiness } {
  return { ...asset, readiness: READINESS_BY_STATUS[asset.status] ?? { code: 'down', color: '#ef4444' } };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyAssetFilters(query: any, params: ListAssetsParams) {
  query = query.where({ organization_id: params.organizationId }).whereNull('deleted_at');

  if (params.status) query = query.andWhere({ status: params.status });
  if (params.assetType) query = query.andWhere({ asset_type: params.assetType });
  if (params.manufacturer) query = query.andWhere({ manufacturer: params.manufacturer });
  if (params.locationId) query = query.andWhere({ location_id: params.locationId });
  if (params.search) {
    const term = `%${params.search}%`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query = query.andWhere((builder: any) => {
      builder.whereILike('code', term).orWhereILike('name', term);
    });
  }

  return query;
}

export async function createAsset(organizationId: string, userId: string, input: CreateAssetInput) {
  let asset: Record<string, unknown>;
  try {
    [asset] = await db('assets')
      .insert({ ...input, organization_id: organizationId, status: input.status ?? 'new' })
      .returning('*');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    if (err?.code === '23505') {
      throw new AppError(`Asset code "${input.code}" already exists in this organization`, 409);
    }
    throw err;
  }

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'asset',
    ip_address: getClientIp() ?? null,
    entity_id: asset.id,
    action: 'create',
    before_state: null,
    after_state: asset,
  });

  log.info({ assetId: asset.id, organizationId }, 'Asset created');

  return attachReadiness(asset as { status: AssetStatus });
}

export async function listAssets(params: ListAssetsParams) {
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
  const sortBy: SortField = ALLOWED_SORT_FIELDS.includes(params.sortBy as SortField) ? (params.sortBy as SortField) : 'created_at';
  const sortOrder = params.sortOrder === 'asc' ? 'asc' : 'desc';

  const countRow = await applyAssetFilters(db('assets'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applyAssetFilters(db('assets'), params)
    .orderBy(sortBy, sortOrder)
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };

  return { data: rows.map(attachReadiness), pagination };
}

export async function getAssetById(organizationId: string, assetId: string) {
  const asset = await db('assets').where({ organization_id: organizationId, id: assetId, deleted_at: null }).first();
  if (!asset) {
    throw new AppError('Asset not found', 404);
  }

  const components = await db('asset_components').where({ organization_id: organizationId, asset_id: assetId }).select('*');

  return { ...attachReadiness(asset), components };
}

export async function updateAsset(organizationId: string, userId: string, assetId: string, input: UpdateAssetInput) {
  const existing = await db('assets').where({ organization_id: organizationId, id: assetId, deleted_at: null }).first();
  if (!existing) {
    throw new AppError('Asset not found', 404);
  }

  const [updated] = await db('assets')
    .where({ id: assetId })
    .update({ ...input, updated_at: new Date() })
    .returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'asset',
    ip_address: getClientIp() ?? null,
    entity_id: assetId,
    action: 'update',
    before_state: existing,
    after_state: updated,
  });

  log.info({ assetId, organizationId }, 'Asset updated');

  return attachReadiness(updated);
}

export async function softDeleteAsset(organizationId: string, userId: string, assetId: string): Promise<void> {
  const existing = await db('assets').where({ organization_id: organizationId, id: assetId, deleted_at: null }).first();
  if (!existing) {
    throw new AppError('Asset not found', 404);
  }

  const deletedAt = new Date();
  await db('assets').where({ id: assetId }).update({ deleted_at: deletedAt, updated_at: deletedAt });

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: userId,
    entity_type: 'asset',
    ip_address: getClientIp() ?? null,
    entity_id: assetId,
    action: 'delete',
    before_state: existing,
    after_state: null,
  });

  log.info({ assetId, organizationId }, 'Asset soft-deleted');
}

export interface AssetLifecycleEvent {
  id: string;
  action: string;
  before_state: unknown;
  after_state: unknown;
  created_at: Date;
  performed_by: { id: string; first_name: string; last_name: string; email: string } | null;
}

export async function getAssetLifecycle(organizationId: string, assetId: string): Promise<AssetLifecycleEvent[]> {
  // Deliberately not filtered by deleted_at: compliance requires the full
  // history to remain visible even after an asset is soft-deleted.
  const asset = await db('assets').where({ organization_id: organizationId, id: assetId }).first();
  if (!asset) {
    throw new AppError('Asset not found', 404);
  }

  const events = await db('audit_log')
    .where({ organization_id: organizationId, entity_type: 'asset', entity_id: assetId })
    .orderBy('created_at', 'asc');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userIds = [...new Set(events.map((event: any) => event.user_id).filter(Boolean))];
  const users = userIds.length
    ? await db('users').whereIn('id', userIds).select('id', 'first_name', 'last_name', 'email')
    : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const usersById = new Map(users.map((user: any) => [user.id, user]));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return events.map((event: any) => ({
    id: event.id,
    action: event.action,
    before_state: event.before_state,
    after_state: event.after_state,
    created_at: event.created_at,
    performed_by: event.user_id ? usersById.get(event.user_id) ?? null : null,
  }));
}
