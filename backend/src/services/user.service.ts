import db from '../config/database';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { AppUserRole, ListUsersParams, Pagination, UserListItem } from '../types/user';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'user.service' });

export async function getUsers(organizationId: string, filters: Omit<ListUsersParams, 'organizationId'> = {}) {
  const params: ListUsersParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);

  const countRow = await db('users').where({ organization_id: organizationId }).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await db('users')
    .where({ organization_id: organizationId })
    .orderBy('created_at', 'asc')
    .limit(limit)
    .offset((page - 1) * limit)
    .select('id', 'first_name', 'last_name', 'email', 'status', 'created_at');

  const pagination: Pagination = { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userIds = rows.map((row: any) => row.id) as string[];
  const roleRows = userIds.length
    ? await db('user_roles').whereIn('user_id', userIds).orderBy('created_at', 'asc').select('user_id', 'role')
    : [];

  // A user can technically hold multiple roles (no unique constraint on user_id
  // alone) — this list surfaces one role per user for a flat table, so the
  // earliest-assigned role wins.
  const roleByUser = new Map<string, AppUserRole>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roleRows.forEach((row: any) => {
    if (!roleByUser.has(row.user_id)) {
      roleByUser.set(row.user_id, row.role);
    }
  });

  const data: UserListItem[] = rows.map((row: Record<string, unknown>) => ({
    ...(row as Omit<UserListItem, 'role'>),
    role: roleByUser.get(row.id as string) ?? null,
  }));

  return { data, pagination };
}

export async function updateUserRole(organizationId: string, actorUserId: string, targetUserId: string, role: AppUserRole): Promise<UserListItem> {
  if (targetUserId === actorUserId) {
    throw new AppError('Cannot change your own role', 400);
  }

  const user = await db('users').where({ organization_id: organizationId, id: targetUserId }).first();
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const existingRoles = await db('user_roles').where({ user_id: targetUserId }).select('role');

  await db.transaction(async (trx) => {
    await trx('user_roles').where({ user_id: targetUserId }).del();
    await trx('user_roles').insert({ organization_id: organizationId, user_id: targetUserId, role });

    await trx('audit_log').insert({
      organization_id: organizationId,
      user_id: actorUserId,
      entity_type: 'user',
      ip_address: getClientIp() ?? null,
      entity_id: targetUserId,
      action: 'user_role_updated',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      before_state: { roles: existingRoles.map((r: any) => r.role) },
      after_state: { role },
    });
  });

  log.info({ targetUserId, organizationId, role }, 'User role updated');

  return {
    id: user.id,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    status: user.status,
    created_at: user.created_at,
    role,
  };
}
