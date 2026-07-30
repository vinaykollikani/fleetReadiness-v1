import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import * as userService from '../services/user.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import { AppUserRole } from '../types/user';

const router = Router();

const ADMIN_ONLY = ['admin'];
const ASSIGNABLE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor', 'technician', 'viewer'];

const listUsersQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const updateRoleSchema = Joi.object({
  role: Joi.string()
    .valid(...ASSIGNABLE_ROLES)
    .required(),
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

router.use(multiTenant);
router.use(requireRoles(...ADMIN_ONLY));

router.get('/', validate(listUsersQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = req.query as Record<string, string>;
    const result = await userService.getUsers(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/role',
  validate(idParamSchema, 'params'),
  validate(updateRoleSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await userService.updateUserRole(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body.role as AppUserRole);
      res.status(200).json({ data: user });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
