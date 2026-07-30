import { Knex } from 'knex';
import db from '../config/database';
import { sendEmail } from '../config/email';
import { assignmentEmail, escapeHtml, lowStockEmail, RenderedEmail } from '../emails/templates';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { CreateNotificationInput, ListNotificationsParams, NotificationType, Pagination } from '../types/notification';

const log = logger.child({ module: 'notification.service' });

/**
 * Types that warrant an email as well as the in-app entry. Read notifications like
 * `system` stay in-app only — emailing every one of them trains people to ignore us.
 */
const EMAILED_TYPES: ReadonlySet<NotificationType> = new Set<NotificationType>([
  'case_assigned',
  'work_order_assigned',
  'sla_breach',
  'inspection_result',
  'certification_expiry',
  'low_stock',
]);

/**
 * Picks a template per notification type, falling back to a generic rendering of the
 * notification's own title/body. The specific templates get the richer layout and a
 * deep link; the fallback guarantees a new type is never silently un-emailable.
 */
function renderNotificationEmail(input: CreateNotificationInput, recipientName: string): RenderedEmail {
  if ((input.type === 'case_assigned' || input.type === 'work_order_assigned') && input.entityId) {
    return assignmentEmail({
      recipientName,
      caseNumber: input.type === 'case_assigned' ? input.title.replace(/^New case assigned:\s*/i, '') : undefined,
      workOrderNumber: input.type === 'work_order_assigned' ? input.title.replace(/^New work order:\s*/i, '') : undefined,
      assetName: input.body ?? 'Unknown asset',
      priority: input.priority ?? 'medium',
      slaDeadline: input.slaDueAt ?? null,
      entityId: input.entityId,
    });
  }

  if (input.type === 'low_stock' && input.lowStock) {
    return lowStockEmail({
      recipientName,
      partName: input.lowStock.partName,
      partNumber: input.lowStock.partNumber,
      quantityAvailable: input.lowStock.quantityAvailable,
      reorderThreshold: input.lowStock.reorderThreshold,
    });
  }

  return {
    subject: input.title,
    html: `<p>${escapeHtml(input.body ?? input.title)}</p>`,
    text: input.body ?? input.title,
  };
}

/**
 * Called directly (in-process) by other services — accepts a knex instance so callers
 * already inside a `db.transaction()` can pass their `trx` through for atomicity,
 * rather than paying HTTP overhead to hit this service's own POST endpoint.
 */
export async function createNotification(knex: Knex, input: CreateNotificationInput): Promise<void> {
  const [notification] = await knex('notifications')
    .insert({
      organization_id: input.organizationId,
      user_id: input.userId,
      title: input.title,
      body: input.body ?? null,
      type: input.type,
      channel: 'in_app',
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
    })
    .returning('*');

  const user = await knex('users').where({ id: input.userId }).select('email', 'first_name', 'last_name').first();
  if (user?.email && EMAILED_TYPES.has(input.type)) {
    const recipientName = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'there';
    const rendered = renderNotificationEmail(input, recipientName);
    // sendEmail never throws — a provider outage must not roll back the transaction
    // this notification was created inside.
    await sendEmail({ to: user.email, ...rendered });
  }

  log.info({ notificationId: notification.id, organizationId: input.organizationId, userId: input.userId, type: input.type }, 'Notification created');
}

export async function getNotifications(organizationId: string, userId: string, filters: Omit<ListNotificationsParams, 'organizationId' | 'userId'> = {}) {
  const params: ListNotificationsParams = { ...filters, organizationId, userId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query: any = db('notifications').where({ organization_id: organizationId, user_id: userId });
  if (params.type) query = query.andWhere({ type: params.type });
  if (params.read === true) query = query.whereNotNull('read_at');
  if (params.read === false) query = query.whereNull('read_at');

  const countRow = await query.clone().count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await query
    .clone()
    .orderBy('created_at', 'desc')
    .limit(limit)
    .offset((page - 1) * limit);

  const unreadCountRow = await db('notifications')
    .where({ organization_id: organizationId, user_id: userId })
    .whereNull('read_at')
    .count({ count: '*' })
    .first();

  const pagination: Pagination = { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };

  return { data: rows, pagination, unread_count: Number(unreadCountRow?.count ?? 0) };
}

export async function markNotificationRead(organizationId: string, userId: string, notificationId: string) {
  const existing = await db('notifications').where({ organization_id: organizationId, user_id: userId, id: notificationId }).first();
  if (!existing) {
    throw new AppError('Notification not found', 404);
  }

  const [updated] = await db('notifications').where({ id: notificationId }).update({ read_at: new Date(), updated_at: new Date() }).returning('*');

  return updated;
}

export async function markAllNotificationsRead(organizationId: string, userId: string): Promise<number> {
  const updated = await db('notifications')
    .where({ organization_id: organizationId, user_id: userId })
    .whereNull('read_at')
    .update({ read_at: new Date(), updated_at: new Date() });

  log.info({ organizationId, userId, updated }, 'All notifications marked read');

  return Number(updated);
}
