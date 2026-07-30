import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import * as authService from '../services/auth.service';
import { AppError } from '../middleware/errorHandler';
import { passwordResetLimiter, signupLimiter } from '../middleware/rateLimiting';

const router = Router();

const signupSchema = Joi.object({
  orgName: Joi.string().trim().min(2).max(100).required(),
  // Optional — derived from orgName when omitted.
  orgSlug: Joi.string()
    .trim()
    .lowercase()
    .pattern(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .min(3)
    .max(50)
    .messages({ 'string.pattern.base': 'orgSlug may contain only lowercase letters, numbers, and hyphens' }),
  firstName: Joi.string().trim().min(1).max(100).required(),
  lastName: Joi.string().trim().min(1).max(100).required(),
  // tlds:false validates syntax but not the TLD registry — the IANA list changes
  // constantly and blocking new or reserved TLDs rejects legitimate addresses.
  email: Joi.string().trim().email({ tlds: { allow: false } }).max(255).required(),
  password: Joi.string().min(8).max(200).required(),
});

const forgotPasswordSchema = Joi.object({
  email: Joi.string().trim().email({ tlds: { allow: false } }).max(255).required(),
  organizationSlug: Joi.string().trim().max(50).required(),
});

const resetPasswordSchema = Joi.object({
  token: Joi.string().trim().hex().length(64).required(),
  newPassword: Joi.string().min(8).max(200).required(),
});

const slugAvailableSchema = Joi.object({
  slug: Joi.string().trim().min(1).max(50).required(),
});

function validate(schema: ObjectSchema, source: 'body' | 'query') {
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

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password, organizationSlug } = req.body ?? {};
    const { user, tokens } = await authService.login({ email, password, organizationSlug });
    res.status(200).json({ data: { user, ...tokens } });
  } catch (err) {
    next(err);
  }
});

router.post('/signup', signupLimiter, validate(signupSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { user, organization, tokens } = await authService.signup(req.body);
    res.status(201).json({ data: { user, organization, ...tokens } });
  } catch (err) {
    next(err);
  }
});

/** Powers the live availability hint on the signup form. */
router.get('/slug-available', validate(slugAvailableSchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slug = authService.slugify(String(req.query.slug));
    const available = await authService.isOrgSlugAvailable(slug);
    res.status(200).json({ data: { slug, available } });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body ?? {};
    const tokens = await authService.refresh(refreshToken);
    res.status(200).json({ data: tokens });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    const accessToken = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : undefined;
    if (!accessToken) {
      throw new AppError('Missing or invalid Authorization header', 401);
    }
    const { refreshToken } = req.body ?? {};
    await authService.logout({ accessToken, refreshToken });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

router.post(
  '/forgot-password',
  passwordResetLimiter,
  validate(forgotPasswordSchema, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await authService.requestPasswordReset(req.body.email, req.body.organizationSlug);
      // Deliberately identical whether or not the account exists — a distinguishable
      // response would let anyone test which emails are registered.
      res.status(200).json({ data: { message: 'If that account exists, a reset link has been sent.' } });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/reset-password', validate(resetPasswordSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    await authService.resetPassword(req.body.token, req.body.newPassword);
    res.status(200).json({ data: { message: 'Password updated. Please sign in with your new password.' } });
  } catch (err) {
    next(err);
  }
});

export default router;
