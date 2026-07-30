import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { getPresignedPhotoUrl, isPhotoKeyOwnedBy, PRESIGNED_URL_TTL_SECONDS } from '../config/s3';
import { AppError } from '../middleware/errorHandler';
import { multiTenant } from '../middleware/multiTenant';

const router = Router();

const presignQuerySchema = Joi.object({
  key: Joi.string().trim().min(1).max(1024).required(),
});

router.use(multiTenant);

/**
 * Signs a stored photo key on demand.
 *
 * Detail endpoints already return presigned URLs, so this exists for clients holding
 * a key whose signature has expired (a page left open past the 1-hour TTL) and for
 * lazy-loading long photo lists.
 */
router.get('/presign', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { error, value } = presignQuerySchema.validate(req.query, { stripUnknown: true });
    if (error) {
      throw new AppError(error.details.map((d) => d.message).join('; '), 400);
    }

    const key = value.key as string;

    // Tenant isolation: the organization segment of the key must match the caller's.
    if (!isPhotoKeyOwnedBy(key, req.auth!.organizationId)) {
      throw new AppError('Forbidden: photo does not belong to this organization', 403);
    }

    const url = await getPresignedPhotoUrl(key);
    res.status(200).json({ data: { url, expiresIn: PRESIGNED_URL_TTL_SECONDS } });
  } catch (err) {
    next(err);
  }
});

export default router;
