import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import * as technicianService from '../services/technician.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import { PerformancePeriod, TechnicianStatus } from '../types/technician';

const router = Router();

const MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
// Deleting a certified skill record is a compliance-sensitive action; the spec
// scopes it more tightly than the general manage roles (no fleet_manager).
const DELETE_SKILL_ROLES = ['admin', 'maintenance_supervisor'];

const STATUSES = ['available', 'busy', 'on_leave', 'inactive'];
const PROFICIENCIES = ['novice', 'intermediate', 'expert'];
const PERIODS = ['all_time', 'last_30_days', 'last_90_days'];

const createTechnicianSchema = Joi.object({
  user_id: Joi.string().guid().required(),
  employee_code: Joi.string().trim().max(255).allow(null, ''),
  location_id: Joi.string().guid(),
});

const updateTechnicianSchema = Joi.object({
  status: Joi.string().valid(...STATUSES),
  location_id: Joi.string().guid().allow(null),
  employee_code: Joi.string().trim().max(255).allow(null, ''),
}).min(1);

const listTechniciansQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid(...STATUSES),
  location_id: Joi.string().guid(),
  skill_name: Joi.string().trim().max(100),
  available: Joi.boolean(),
  search: Joi.string().trim().max(200),
  sortBy: Joi.string().valid('created_at', 'status', 'employee_code').default('created_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
});

const upsertSkillSchema = Joi.object({
  skill_name: Joi.string().trim().min(1).max(100).required(),
  proficiency: Joi.string()
    .valid(...PROFICIENCIES)
    .required(),
  certification_issuer: Joi.string().trim().max(255).allow(null, ''),
  certified_at: Joi.string().isoDate().allow(null),
  certification_expires_at: Joi.string().isoDate().allow(null),
});

const performanceQuerySchema = Joi.object({
  period: Joi.string()
    .valid(...PERIODS)
    .default('all_time'),
});

const availableQuerySchema = Joi.object({
  skill_name: Joi.string().trim().min(1).max(100).required(),
  location_id: Joi.string().guid(),
});

const idParamSchema = Joi.object({ id: Joi.string().guid().required() });
const skillParamSchema = Joi.object({ id: Joi.string().guid().required(), skill_name: Joi.string().trim().min(1).required() });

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

router.post('/', requireRoles(...MANAGE_ROLES), validate(createTechnicianSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const technician = await technicianService.createTechnician(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(201).json({ data: technician });
  } catch (err) {
    next(err);
  }
});

router.get('/available', validate(availableQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { skill_name, location_id } = req.query as Record<string, string>;
    const result = await technicianService.getAvailableTechnicians({
      organizationId: req.auth!.organizationId,
      skillName: skill_name,
      locationId: location_id,
    });
    res.status(200).json({ data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/', validate(listTechniciansQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, status, location_id, skill_name, available, search, sortBy, sortOrder } = req.query as Record<string, string>;
    const result = await technicianService.getTechnicians(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: status as TechnicianStatus | undefined,
      locationId: location_id,
      skillName: skill_name,
      available: available === 'true' || (available as unknown as boolean) === true,
      search,
      sortBy: sortBy as 'created_at' | 'status' | 'employee_code' | undefined,
      sortOrder: sortOrder as 'asc' | 'desc' | undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const technician = await technicianService.getTechnicianById(req.auth!.organizationId, req.params.id);
    res.status(200).json({ data: technician });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/:id/performance',
  validate(idParamSchema, 'params'),
  validate(performanceQuerySchema, 'query'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const performance = await technicianService.getPerformance(
        req.auth!.organizationId,
        req.params.id,
        (req.query.period as PerformancePeriod) ?? 'all_time'
      );
      res.status(200).json({ data: performance });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  requireRoles(...MANAGE_ROLES),
  validate(idParamSchema, 'params'),
  validate(updateTechnicianSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const technician = await technicianService.updateTechnician(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body);
      res.status(200).json({ data: technician });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/skills',
  requireRoles(...MANAGE_ROLES),
  validate(idParamSchema, 'params'),
  validate(upsertSkillSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const skill = await technicianService.upsertSkill(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body);
      res.status(200).json({ data: skill });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id/skills/:skill_name',
  requireRoles(...DELETE_SKILL_ROLES),
  validate(skillParamSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await technicianService.deleteSkill(req.auth!.organizationId, req.auth!.userId, req.params.id, req.params.skill_name);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
