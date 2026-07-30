import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import db from '../config/database';
import * as auditService from '../services/audit.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';

const router = Router();

const VIEW_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
const EXPORT_ROLES = ['admin'];

const CSV_COLUMNS = ['timestamp', 'entity_type', 'entity_id', 'action', 'user_name', 'user_email', 'before_state', 'after_state'] as const;

const listAuditLogQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(200).default(50),
  entity_type: Joi.string().trim().max(100),
  entity_id: Joi.string().guid(),
  // Either an exact user_id UUID or a name-search term — see audit.service.ts's
  // applyAuditLogFilters, which branches on whether this looks like a UUID.
  user_id: Joi.string().trim().max(200),
  action: Joi.string().trim().max(100),
  date_from: Joi.string().isoDate(),
  date_to: Joi.string().isoDate(),
  search: Joi.string().trim().max(200),
});

const exportQuerySchema = Joi.object({
  entity_type: Joi.string().trim().max(100),
  date_from: Joi.string().isoDate().required(),
  date_to: Joi.string().isoDate().required(),
});

const entityParamSchema = Joi.object({
  entity_type: Joi.string().trim().min(1).required(),
  entity_id: Joi.string().guid().required(),
});

function validate(schema: ObjectSchema, source: 'body' | 'query' | 'params') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req[source], { abortEarly: false, stripUnknown: true });
    if (error) {
      next(new AppError(error.details.map((d) => d.message).join('; '), 400));
      return;
    }
    Object.assign(req[source], value);
    next();
  };
}

router.use(multiTenant);
router.use(requireRoles(...VIEW_ROLES));

// Registered before the "/:entity_type/:entity_id" shortcut so "export" is never
// swallowed by it.
router.get('/export', requireRoles(...EXPORT_ROLES), validate(exportQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { entity_type, date_from, date_to } = req.query as Record<string, string>;
    // Joi's isoDate() normalizes "2026-01-01" into a full timestamp
    // ("2026-01-01T00:00:00.000Z") — take only the date portion for the filename, since
    // colons are invalid in filenames on some filesystems and the full timestamp is
    // needlessly verbose here.
    const dateFromLabel = date_from.split('T')[0];
    const dateToLabel = date_to.split('T')[0];

    // Pre-fetched once (not per-row) — every audit_log row in this export belongs to
    // the same organization, so this single query covers the whole stream.
    const users = await db('users').where({ organization_id: req.auth!.organizationId }).select('id', 'first_name', 'last_name', 'email');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const usersById = new Map(users.map((u: any) => [u.id, u]));

    res.status(200);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="audit-log-${dateFromLabel}-${dateToLabel}.csv"`);

    res.write(`${CSV_COLUMNS.join(',')}\n`);

    const query = auditService.getAuditLogExportQuery(req.auth!.organizationId, { entityType: entity_type, dateFrom: date_from, dateTo: date_to });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for await (const row of query.stream() as any) {
      const user = row.user_id ? usersById.get(row.user_id) : null;
      const line = [
        row.created_at,
        row.entity_type,
        row.entity_id,
        row.action,
        user ? `${user.first_name} ${user.last_name}` : '',
        user?.email ?? '',
        row.before_state,
        row.after_state,
      ]
        .map(auditService.csvEscape)
        .join(',');
      res.write(`${line}\n`);
    }

    res.end();
  } catch (err) {
    next(err);
  }
});

router.get('/:entity_type/:entity_id', validate(entityParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const entries = await auditService.getAuditLogForEntity(req.auth!.organizationId, req.params.entity_type, req.params.entity_id);
    res.status(200).json({ data: entries });
  } catch (err) {
    next(err);
  }
});

router.get('/', validate(listAuditLogQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, entity_type, entity_id, user_id, action, date_from, date_to, search } = req.query as Record<string, string>;
    const result = await auditService.getAuditLog(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      entityType: entity_type,
      entityId: entity_id,
      userId: user_id,
      action,
      dateFrom: date_from,
      dateTo: date_to,
      search,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
