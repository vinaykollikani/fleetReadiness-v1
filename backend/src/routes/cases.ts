import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import * as maintenanceService from '../services/maintenance.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import { CasePriority, CaseSlaFilter, CaseStatus } from '../types/maintenance';

const router = Router();

const CASE_MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

const PRIORITIES = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['open', 'assigned', 'in_progress', 'inspection', 'completed', 'archived', 'on_hold', 'cancelled'];
const SLA_STATUSES = ['overdue', 'due_soon', 'on_track'];

const createCaseSchema = Joi.object({
  asset_id: Joi.string().guid().required(),
  title: Joi.string().trim().min(1).max(255).required(),
  description: Joi.string().trim().max(5000).allow(null, ''),
  priority: Joi.string()
    .valid(...PRIORITIES)
    .required(),
  defect_id: Joi.string().guid(),
});

const updateCaseSchema = Joi.object({
  status: Joi.string().valid(...STATUSES),
  assigned_to: Joi.string().guid(),
  priority: Joi.string().valid(...PRIORITIES),
  title: Joi.string().trim().min(1).max(255),
  description: Joi.string().trim().max(5000).allow(null, ''),
}).min(1);

const listCasesQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid(...STATUSES),
  priority: Joi.string().valid(...PRIORITIES),
  assetId: Joi.string().guid(),
  assignedTo: Joi.string().guid(),
  slaStatus: Joi.string().valid(...SLA_STATUSES),
  search: Joi.string().trim().max(200),
  sortBy: Joi.string().valid('created_at', 'sla_due_at', 'priority').default('sla_due_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
});

const idParamSchema = Joi.object({
  id: Joi.string().guid().required(),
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

router.post('/', requireRoles(...CASE_MANAGE_ROLES), validate(createCaseSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const maintenanceCase = await maintenanceService.createCase(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(201).json({ data: maintenanceCase });
  } catch (err) {
    next(err);
  }
});

router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await maintenanceService.getCaseStats(req.auth!.organizationId);
    res.status(200).json({ data: stats });
  } catch (err) {
    next(err);
  }
});

router.get('/', validate(listCasesQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, status, priority, assetId, assignedTo, slaStatus, search, sortBy, sortOrder } = req.query as Record<string, string>;
    const result = await maintenanceService.getCases(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: status as CaseStatus | undefined,
      priority: priority as CasePriority | undefined,
      assetId,
      assignedTo,
      slaStatus: slaStatus as CaseSlaFilter | undefined,
      search,
      sortBy: sortBy as 'created_at' | 'sla_due_at' | 'priority' | undefined,
      sortOrder: sortOrder as 'asc' | 'desc' | undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const maintenanceCase = await maintenanceService.getCaseById(req.auth!.organizationId, req.params.id);
    res.status(200).json({ data: maintenanceCase });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requireRoles(...CASE_MANAGE_ROLES),
  validate(idParamSchema, 'params'),
  validate(updateCaseSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const maintenanceCase = await maintenanceService.updateCase(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body);
      res.status(200).json({ data: maintenanceCase });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
