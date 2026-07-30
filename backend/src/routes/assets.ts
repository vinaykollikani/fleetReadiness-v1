import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import * as assetService from '../services/asset.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import logger from '../utils/logger';

const log = logger.child({ module: 'assets.route' });
const router = Router();

const MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

const ASSET_STATUSES = ['new', 'active', 'maintenance', 'retired'];

const createAssetSchema = Joi.object({
  code: Joi.string().trim().min(1).max(100).required(),
  name: Joi.string().trim().min(1).max(255).required(),
  asset_type: Joi.string().trim().min(1).max(100).required(),
  serial_number: Joi.string().trim().max(255).allow(null, ''),
  manufacturer: Joi.string().trim().max(255).allow(null, ''),
  model: Joi.string().trim().max(255).allow(null, ''),
  location_id: Joi.string().guid().allow(null),
  status: Joi.string().valid(...ASSET_STATUSES),
  photo_url: Joi.string().uri().allow(null, ''),
  purchased_at: Joi.string().isoDate().allow(null),
  warranty_expires_at: Joi.string().isoDate().allow(null),
  metadata: Joi.object().unknown(true),
});

const updateAssetSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255),
  asset_type: Joi.string().trim().min(1).max(100),
  serial_number: Joi.string().trim().max(255).allow(null, ''),
  manufacturer: Joi.string().trim().max(255).allow(null, ''),
  model: Joi.string().trim().max(255).allow(null, ''),
  location_id: Joi.string().guid().allow(null),
  status: Joi.string().valid(...ASSET_STATUSES),
  photo_url: Joi.string().uri().allow(null, ''),
  purchased_at: Joi.string().isoDate().allow(null),
  warranty_expires_at: Joi.string().isoDate().allow(null),
  metadata: Joi.object().unknown(true),
}).min(1);

const listAssetsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid(...ASSET_STATUSES),
  assetType: Joi.string().trim().max(100),
  manufacturer: Joi.string().trim().max(255),
  locationId: Joi.string().guid(),
  search: Joi.string().trim().max(200),
  sortBy: Joi.string().valid('created_at', 'name', 'status').default('created_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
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

router.post(
  '/',
  requireRoles(...MANAGE_ROLES),
  validate(createAssetSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const asset = await assetService.createAsset(req.auth!.organizationId, req.auth!.userId, req.body);
      res.status(201).json({ data: asset });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', validate(listAssetsQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, status, assetType, manufacturer, locationId, search, sortBy, sortOrder } = req.query as Record<string, string>;
    const result = await assetService.listAssets({
      organizationId: req.auth!.organizationId,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: status as assetService.AssetStatus | undefined,
      assetType,
      manufacturer,
      locationId,
      search,
      sortBy: sortBy as 'created_at' | 'name' | 'status' | undefined,
      sortOrder: sortOrder as 'asc' | 'desc' | undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const asset = await assetService.getAssetById(req.auth!.organizationId, req.params.id);
    res.status(200).json({ data: asset });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/lifecycle', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const events = await assetService.getAssetLifecycle(req.auth!.organizationId, req.params.id);
    res.status(200).json({ data: events });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requireRoles(...MANAGE_ROLES),
  validate(idParamSchema, 'params'),
  validate(updateAssetSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const asset = await assetService.updateAsset(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body);
      res.status(200).json({ data: asset });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  requireRoles(...MANAGE_ROLES),
  validate(idParamSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await assetService.softDeleteAsset(req.auth!.organizationId, req.auth!.userId, req.params.id);
      log.info({ assetId: req.params.id, organizationId: req.auth!.organizationId }, 'Asset deleted via API');
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

export default router;
