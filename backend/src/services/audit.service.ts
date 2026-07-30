import { Knex } from 'knex';
import db from '../config/database';

export interface ListAuditLogParams {
  organizationId: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
  action?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyAuditLogFilters(query: any, params: ListAuditLogParams) {
  query = query.where({ organization_id: params.organizationId });

  if (params.entityType) query = query.andWhere({ entity_type: params.entityType });
  if (params.entityId) query = query.andWhere({ entity_id: params.entityId });
  if (params.userId) {
    if (UUID_PATTERN.test(params.userId)) {
      query = query.andWhere({ user_id: params.userId });
    } else {
      // Not a UUID — treat as a name search against the acting user's first/last name.
      const term = `%${params.userId}%`;
      query = query.whereIn(
        'user_id',
        db('users')
          .where({ organization_id: params.organizationId })
          .whereRaw("first_name || ' ' || last_name ILIKE ?", [term])
          .select('id')
      );
    }
  }
  if (params.action) query = query.andWhere({ action: params.action });
  if (params.dateFrom) query = query.andWhere('created_at', '>=', params.dateFrom);
  if (params.dateTo) query = query.andWhere('created_at', '<=', params.dateTo);
  if (params.search) {
    const term = `%${params.search}%`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query = query.andWhere((builder: any) => {
      builder.whereILike('action', term).orWhereILike('entity_type', term);
    });
  }

  return query;
}

async function attachUsers<T extends { user_id: string | null }>(rows: T[]) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userIds = [...new Set(rows.map((row: any) => row.user_id).filter(Boolean))] as string[];
  const users = userIds.length ? await db('users').whereIn('id', userIds).select('id', 'first_name', 'last_name', 'email') : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const usersById = new Map(users.map((u: any) => [u.id, u]));

  return rows.map((row: Record<string, unknown>) => {
    const user = row.user_id ? usersById.get(row.user_id as string) : null;
    return {
      ...row,
      created_by_name: user ? `${user.first_name} ${user.last_name}` : null,
      created_by_email: user?.email ?? null,
    };
  });
}

export async function getAuditLog(organizationId: string, filters: Omit<ListAuditLogParams, 'organizationId'> = {}) {
  const params: ListAuditLogParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);

  const countRow = await applyAuditLogFilters(db('audit_log'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applyAuditLogFilters(db('audit_log'), params)
    .orderBy('created_at', 'desc')
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
  const data = await attachUsers(rows);

  return { data, pagination };
}

export async function getAuditLogForEntity(organizationId: string, entityType: string, entityId: string) {
  const rows = await db('audit_log')
    .where({ organization_id: organizationId, entity_type: entityType, entity_id: entityId })
    .orderBy('created_at', 'desc');

  return attachUsers(rows);
}

/** Returns an un-executed query builder for the route layer to `.stream()` — keeps the
 * HTTP streaming/CSV-formatting concern out of the service layer. */
export function getAuditLogExportQuery(organizationId: string, filters: Omit<ListAuditLogParams, 'organizationId' | 'page' | 'limit'> = {}): Knex.QueryBuilder {
  const params: ListAuditLogParams = { ...filters, organizationId };
  return applyAuditLogFilters(db('audit_log'), params).orderBy('created_at', 'desc');
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
