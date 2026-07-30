import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import db from '../config/database';
import { INTERNAL_SERVICE_SECRET } from '../config/secrets';
import * as notificationService from '../services/notification.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant } from '../middleware/multiTenant';
import { NotificationEntityType, NotificationType } from '../types/notification';

const router = Router();

const NOTIFICATION_TYPES: NotificationType[] = [
  'case_assigned',
  'work_order_assigned',
  'sla_breach',
  'defect_reported',
  'inspection_result',
  'certification_expiry',
  'low_stock',
  'system',
];
const ENTITY_TYPES: NotificationEntityType[] = ['case', 'work_order', 'defect', 'technician', 'part'];

const listNotificationsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  read: Joi.boolean(),
  type: Joi.string().valid(...NOTIFICATION_TYPES),
});

const createNotificationSchema = Joi.object({
  user_id: Joi.string().guid().required(),
  title: Joi.string().trim().min(1).max(255).required(),
  body: Joi.string().trim().max(5000).allow(null, ''),
  type: Joi.string()
    .valid(...NOTIFICATION_TYPES)
    .required(),
  entity_type: Joi.string().valid(...ENTITY_TYPES),
  entity_id: Joi.string().guid(),
});

const idParamSchema = Joi.object({ id: Joi.string().guid().required() });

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

/** Server-to-server callers authenticate via a shared secret header, not a user JWT —
 * there's no req.auth to derive tenant/user context from, so this route is registered
 * before multiTenant is applied to the rest of this router. */
function requireInternalServiceSecret(req: Request, res: Response, next: NextFunction): void {
  const provided = req.headers['x-internal-service'];
  if (provided !== INTERNAL_SERVICE_SECRET) {
    next(new AppError('Forbidden: internal service call only', 403));
    return;
  }
  next();
}

router.post(
  '/',
  requireInternalServiceSecret,
  validate(createNotificationSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await db('users').where({ id: req.body.user_id }).first();
      if (!targetUser) {
        throw new AppError('User not found', 404);
      }

      await notificationService.createNotification(db, {
        organizationId: targetUser.organization_id,
        userId: req.body.user_id,
        title: req.body.title,
        body: req.body.body,
        type: req.body.type,
        entityType: req.body.entity_type,
        entityId: req.body.entity_id,
      });

      res.status(201).json({ data: { created: true } });
    } catch (err) {
      next(err);
    }
  }
);

router.use(multiTenant);

router.get('/', validate(listNotificationsQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, read, type } = req.query as Record<string, string>;
    const result = await notificationService.getNotifications(req.auth!.organizationId, req.auth!.userId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      read: read === undefined ? undefined : read === 'true' || (read as unknown as boolean) === true,
      type: type as NotificationType | undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await notificationService.markAllNotificationsRead(req.auth!.organizationId, req.auth!.userId);
    res.status(200).json({ data: { updated } });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notification = await notificationService.markNotificationRead(req.auth!.organizationId, req.auth!.userId, req.params.id);
    res.status(200).json({ data: notification });
  } catch (err) {
    next(err);
  }
});

export default router;
