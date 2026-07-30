import { Router, Request, Response, NextFunction } from 'express';
import * as organizationService from '../services/organization.service';
import { multiTenant } from '../middleware/multiTenant';

const router = Router();

router.use(multiTenant);

router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const organization = await organizationService.getMyOrganization(req.auth!.organizationId);
    res.status(200).json({ data: organization });
  } catch (err) {
    next(err);
  }
});

export default router;
