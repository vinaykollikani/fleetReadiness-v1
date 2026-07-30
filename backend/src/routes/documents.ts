import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import multer from 'multer';
import * as documentService from '../services/document.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import { DocumentType } from '../types/document';

const router = Router();

// Uploading reference material (manuals/procedures) is a supervisory/compliance
// action, not something field technicians or read-only viewers do.
const CREATE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor', 'compliance_officer'];
// Spec scopes metadata edits tighter than creation — admin/supervisor only.
const UPDATE_ROLES = ['admin', 'maintenance_supervisor'];

const DOCUMENT_TYPES: DocumentType[] = ['manual', 'service_bulletin', 'work_instruction', 'safety_procedure', 'other'];
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(new AppError('Only PDF, Word, and plain text documents are allowed', 400));
      return;
    }
    cb(null, true);
  },
});

/** Wraps multer so file-upload failures (bad type, too large) become AppErrors instead of raw 500s. */
function uploadFile(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    next(err instanceof AppError ? err : new AppError(err instanceof Error ? err.message : 'File upload failed', 400));
  });
}

const createDocumentSchema = Joi.object({
  title: Joi.string().trim().min(1).max(255).required(),
  document_type: Joi.string()
    .valid(...DOCUMENT_TYPES)
    .required(),
  version: Joi.string().trim().min(1).max(50).required(),
  asset_type: Joi.string().trim().max(100).allow(null, ''),
  manufacturer: Joi.string().trim().max(255).allow(null, ''),
  model: Joi.string().trim().max(255).allow(null, ''),
  previous_version_id: Joi.string().guid(),
});

const updateDocumentSchema = Joi.object({
  title: Joi.string().trim().min(1).max(255),
  document_type: Joi.string().valid(...DOCUMENT_TYPES),
  asset_type: Joi.string().trim().max(100).allow(null, ''),
  manufacturer: Joi.string().trim().max(255).allow(null, ''),
  model: Joi.string().trim().max(255).allow(null, ''),
}).min(1);

const listDocumentsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  document_type: Joi.string().valid(...DOCUMENT_TYPES),
  asset_type: Joi.string().trim().max(100),
  manufacturer: Joi.string().trim().max(255),
  model: Joi.string().trim().max(255),
  is_superseded: Joi.boolean().default(false),
  search: Joi.string().trim().max(200),
});

const searchQuerySchema = Joi.object({
  q: Joi.string().trim().min(1).max(200).required(),
  limit: Joi.number().integer().min(1).max(50).default(10),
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

router.post('/', requireRoles(...CREATE_ROLES), uploadFile, validate(createDocumentSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const file = req.file;
    if (!file) {
      throw new AppError('A file is required', 400);
    }

    const document = await documentService.createDocument(req.auth!.organizationId, req.auth!.userId, {
      ...req.body,
      file: { buffer: file.buffer, originalname: file.originalname, mimetype: file.mimetype, size: file.size },
    });
    res.status(201).json({ data: document });
  } catch (err) {
    next(err);
  }
});

router.get('/search', validate(searchQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { q, limit } = req.query as Record<string, string>;
    const results = await documentService.searchDocuments(req.auth!.organizationId, q, Number(limit));
    res.status(200).json({ data: results });
  } catch (err) {
    next(err);
  }
});

router.get('/', validate(listDocumentsQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, document_type, asset_type, manufacturer, model, is_superseded, search } = req.query as Record<string, string>;
    const result = await documentService.getDocuments(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      documentType: document_type as DocumentType | undefined,
      assetType: asset_type,
      manufacturer,
      model,
      isSuperseded: is_superseded === 'true' || (is_superseded as unknown as boolean) === true,
      search,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const document = await documentService.getDocumentById(req.auth!.organizationId, req.auth!.userId, req.params.id);
    res.status(200).json({ data: document });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/download', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const presignedUrl = await documentService.getDocumentDownloadUrl(req.auth!.organizationId, req.auth!.userId, req.params.id);
    res.redirect(302, presignedUrl);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requireRoles(...UPDATE_ROLES),
  validate(idParamSchema, 'params'),
  validate(updateDocumentSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const document = await documentService.updateDocument(req.auth!.organizationId, req.auth!.userId, req.params.id, req.body);
      res.status(200).json({ data: document });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
