import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import multer from 'multer';
import * as workOrderService from '../services/workOrder.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import { WorkOrderPhotoUpload, WorkOrderStatus } from '../types/workOrder';

const router = Router();

const CREATE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
const UPDATE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor', 'technician'];
const MANAGER_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
// Only managers/supervisors may reassign, reprioritize, or re-estimate a work order —
// a technician can update everything else (status, notes, parts, photos).
const MANAGER_ONLY_FIELDS = ['assigned_to', 'priority', 'estimated_hours'];

const PRIORITIES = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['assigned', 'acknowledged', 'in_progress', 'paused', 'completed', 'cancelled'];

const partUsedSchema = Joi.object({
  part_id: Joi.string().guid().required(),
  name: Joi.string().trim().min(1).max(255).required(),
  quantity: Joi.number().integer().min(1).required(),
  unit_cost: Joi.number().min(0).required(),
});

const createWorkOrderSchema = Joi.object({
  case_id: Joi.string().guid().required(),
  title: Joi.string().trim().min(1).max(255).required(),
  description: Joi.string().trim().max(5000).allow(null, ''),
  priority: Joi.string()
    .valid(...PRIORITIES)
    .required(),
  assigned_to: Joi.string().guid(),
  estimated_hours: Joi.number().min(0),
});

const updateWorkOrderSchema = Joi.object({
  status: Joi.string().valid(...STATUSES),
  notes: Joi.string().trim().max(5000).allow(null, ''),
  parts_used: Joi.array().items(partUsedSchema),
  photo_urls: Joi.array().items(Joi.string().uri()),
  estimated_hours: Joi.number().min(0),
  assigned_to: Joi.string().guid(),
  priority: Joi.string().valid(...PRIORITIES),
}).min(1);

const listWorkOrdersQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid(...STATUSES),
  assignedTo: Joi.string().guid(),
  assetId: Joi.string().guid(),
  caseId: Joi.string().guid(),
  my_orders: Joi.boolean().default(false),
  search: Joi.string().trim().max(200),
  sortBy: Joi.string().valid('created_at', 'status').default('created_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
});

const idParamSchema = Joi.object({
  id: Joi.string().guid().required(),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new AppError('Only image uploads are allowed for work order photos', 400));
      return;
    }
    cb(null, true);
  },
});

/** Wraps multer so file-upload failures (bad type, too large, too many) become AppErrors instead of raw 500s. */
function uploadPhotos(req: Request, res: Response, next: NextFunction): void {
  upload.array('photos', 10)(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    next(err instanceof AppError ? err : new AppError(err instanceof Error ? err.message : 'Photo upload failed', 400));
  });
}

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

/** Rejects a PATCH that touches a manager-only field unless the caller holds a manager role. */
function enforceFieldPermissions(req: Request, res: Response, next: NextFunction): void {
  const isManager = req.auth!.roles.some((role) => MANAGER_ROLES.includes(role));
  const restrictedFieldsUsed = MANAGER_ONLY_FIELDS.filter((field) => req.body[field] !== undefined);
  if (!isManager && restrictedFieldsUsed.length > 0) {
    next(new AppError(`Forbidden: only a manager or supervisor can update: ${restrictedFieldsUsed.join(', ')}`, 403));
    return;
  }
  next();
}

router.use(multiTenant);

router.post('/', requireRoles(...CREATE_ROLES), validate(createWorkOrderSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workOrder = await workOrderService.createWorkOrder(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(201).json({ data: workOrder });
  } catch (err) {
    next(err);
  }
});

router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await workOrderService.getWorkOrderStats(req.auth!.organizationId, req.auth!.userId);
    res.status(200).json({ data: stats });
  } catch (err) {
    next(err);
  }
});

router.get('/', validate(listWorkOrdersQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, status, assignedTo, assetId, caseId, my_orders: myOrders, search, sortBy, sortOrder } = req.query as Record<string, string>;
    const result = await workOrderService.getWorkOrders(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: status as WorkOrderStatus | undefined,
      assignedTo,
      assetId,
      caseId,
      myOrders: myOrders === 'true' || (myOrders as unknown as boolean) === true,
      requestingUserId: req.auth!.userId,
      search,
      sortBy: sortBy as 'created_at' | 'status' | undefined,
      sortOrder: sortOrder as 'asc' | 'desc' | undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workOrder = await workOrderService.getWorkOrderById(req.auth!.organizationId, req.params.id);
    res.status(200).json({ data: workOrder });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requireRoles(...UPDATE_ROLES),
  validate(idParamSchema, 'params'),
  validate(updateWorkOrderSchema, 'body'),
  enforceFieldPermissions,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workOrder = await workOrderService.updateWorkOrder(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body);
      res.status(200).json({ data: workOrder });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/photos',
  requireRoles(...UPDATE_ROLES),
  validate(idParamSchema, 'params'),
  uploadPhotos,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const photos = ((req.files as Express.Multer.File[] | undefined) ?? []).map<WorkOrderPhotoUpload>((file) => ({
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
      }));
      const photoUrls = await workOrderService.addWorkOrderPhotos(req.auth!.organizationId, req.auth!.userId, req.params.id, photos);
      res.status(200).json({ data: { photo_urls: photoUrls } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
