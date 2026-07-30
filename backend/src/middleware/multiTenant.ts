import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AccessTokenPayload, isAccessTokenBlacklisted, isUserInvalidated } from '../services/auth.service';
import { JWT_SECRET } from '../config/secrets';
import { AppError } from './errorHandler';

export interface AuthContext {
  userId: string;
  organizationId: string;
  roles: string[];
  jti: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Verifies the bearer access token and attaches { userId, organizationId, roles }
 * to req.auth. organizationId becomes the tenant scope every downstream handler
 * must filter its queries by — this is the single source of truth for "which
 * tenant is making this request."
 */
export async function multiTenant(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Missing or invalid Authorization header', 401);
    }
    const token = authHeader.slice('Bearer '.length);

    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, JWT_SECRET) as AccessTokenPayload;
    } catch {
      throw new AppError('Invalid or expired token', 401);
    }

    if (payload.type !== 'access') {
      throw new AppError('Invalid token type', 401);
    }

    if (!payload.organizationId) {
      throw new AppError('Token missing tenant context', 401);
    }

    if (await isAccessTokenBlacklisted(payload.jti)) {
      throw new AppError('Token has been revoked', 401);
    }

    // A password reset invalidates every session issued before it.
    if (await isUserInvalidated(payload.sub, payload.iat)) {
      throw new AppError('Session invalidated, please sign in again', 401);
    }

    req.auth = {
      userId: payload.sub,
      organizationId: payload.organizationId,
      roles: payload.roles ?? [],
      jti: payload.jti,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Guards a route that loads a specific tenant-owned resource. Pass a function
 * that extracts the resource's organization_id (e.g. from a record already
 * fetched by an earlier handler) and this rejects cross-tenant access with 403.
 */
export function enforceTenantMatch(getResourceOrganizationId: (req: Request) => string | undefined) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const resourceOrganizationId = getResourceOrganizationId(req);
    if (!req.auth || !resourceOrganizationId || resourceOrganizationId !== req.auth.organizationId) {
      next(new AppError('Forbidden: cross-tenant access denied', 403));
      return;
    }
    next();
  };
}

/** Restricts a route to callers holding at least one of the given roles. */
export function requireRoles(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth || !req.auth.roles.some((role) => allowedRoles.includes(role))) {
      next(new AppError('Forbidden: insufficient role', 403));
      return;
    }
    next();
  };
}
