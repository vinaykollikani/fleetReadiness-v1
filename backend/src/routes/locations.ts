import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import * as locationService from '../services/location.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';

const router = Router();

const MANAGE_ROLES = ['admin', 'fleet_manager'];
const LOCATION_TYPES = ['warehouse', 'field_site', 'headquarters'];

const createLocationSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255).required(),
  address: Joi.string().trim().max(500).allow(null, ''),
  location_type: Joi.string().valid(...LOCATION_TYPES),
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

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const locations = await locationService.getLocations(req.auth!.organizationId);
    // Locations rarely change — safe to let clients cache briefly.
    res.set('Cache-Control', 'private, max-age=300');
    res.status(200).json({ data: locations });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles(...MANAGE_ROLES), validate(createLocationSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const location = await locationService.createLocation(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(201).json({ data: location });
  } catch (err) {
    next(err);
  }
});

export default router;
