import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import multer from 'multer';
import * as defectService from '../services/defect.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import { DefectPhotoUpload, DefectSeverity, DefectStatus } from '../types/defect';
import logger from '../utils/logger';

const log = logger.child({ module: 'defects.route' });
const router = Router();

// Anyone but a read-only viewer can report a defect (technicians, managers, and
// automated systems all report issues per the PRD).
const REPORT_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor', 'technician', 'compliance_officer'];
const REVIEW_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor', 'technician'];
const CASE_LINK_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['open', 'merged', 'closed'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new AppError('Only image uploads are allowed for defect photos', 400));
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

const createDefectSchema = Joi.object({
  asset_id: Joi.string().guid().required(),
  title: Joi.string().trim().min(1).max(255).required(),
  description: Joi.string().trim().max(5000).allow(null, ''),
  initial_diagnosis: Joi.string().trim().max(5000).allow(null, ''),
  severity: Joi.string()
    .valid(...SEVERITIES)
    .required(),
});

const updateDefectSchema = Joi.object({
  status: Joi.string().valid(...STATUSES),
  initial_diagnosis: Joi.string().trim().max(5000).allow(null, ''),
  merged_into_defect_id: Joi.string().guid().allow(null),
}).min(1);

const listDefectsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid(...STATUSES),
  severity: Joi.string().valid(...SEVERITIES),
  assetId: Joi.string().guid(),
  reportedBy: Joi.string().guid(),
  search: Joi.string().trim().max(200),
  sortBy: Joi.string().valid('created_at', 'severity', 'status').default('created_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
});

const idParamSchema = Joi.object({
  id: Joi.string().guid().required(),
});

const linkCaseSchema = Joi.object({
  case_id: Joi.string().guid().required(),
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
  requireRoles(...REPORT_ROLES),
  uploadPhotos,
  validate(createDefectSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const photos = (req.files as Express.Multer.File[] | undefined)?.map<DefectPhotoUpload>((file) => ({
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
      }));

      const defect = await defectService.createDefect(req.auth!.organizationId, req.auth!.userId, {
        ...req.body,
        photos,
      });
      res.status(201).json({ data: defect });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', validate(listDefectsQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, status, severity, assetId, reportedBy, search, sortBy, sortOrder } = req.query as Record<string, string>;
    const result = await defectService.getDefects(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: status as DefectStatus | undefined,
      severity: severity as DefectSeverity | undefined,
      assetId,
      reportedBy,
      search,
      sortBy: sortBy as 'created_at' | 'severity' | 'status' | undefined,
      sortOrder: sortOrder as 'asc' | 'desc' | undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const defect = await defectService.getDefectById(req.auth!.organizationId, req.params.id);
    res.status(200).json({ data: defect });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requireRoles(...REVIEW_ROLES),
  validate(idParamSchema, 'params'),
  validate(updateDefectSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const defect = await defectService.updateDefect(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body);
      res.status(200).json({ data: defect });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/case',
  requireRoles(...CASE_LINK_ROLES),
  validate(idParamSchema, 'params'),
  validate(linkCaseSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await defectService.linkDefectToCase(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body.case_id);
      log.info({ defectId: req.params.id, caseId: req.body.case_id, organizationId: req.auth!.organizationId }, 'Defect linked to case via API');
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
