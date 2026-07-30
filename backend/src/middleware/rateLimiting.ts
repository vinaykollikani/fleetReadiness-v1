import rateLimit, { Options } from 'express-rate-limit';
import { Request } from 'express';

/**
 * Rate limiters. Without these, POST /auth/login is both a credential-stuffing
 * vector and a CPU-exhaustion DoS — every attempt costs a ~100ms bcrypt comparison.
 *
 * Storage is in-memory, which is per-process. That is correct for a single instance;
 * running multiple replicas requires a shared store (rate-limit-redis) so the limits
 * are enforced across the fleet rather than per-process.
 */

const shared: Partial<Options> = {
  standardHeaders: true,
  legacyHeaders: false,
  // Tests and health checks would otherwise trip limits across a suite run.
  skip: () => process.env.NODE_ENV === 'test',
};

/** Strict — unauthenticated auth endpoints (login, refresh, logout). */
export const authLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Too many attempts. Try again in 15 minutes.' },
});

/** Very strict — signup creates an organization, so abuse is expensive. */
export const signupLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: 'Too many signup attempts. Try again in an hour.' },
});

/**
 * Password reset requests, keyed by the target email rather than the caller's IP —
 * IP-keying lets one attacker spread requests across proxies to spam a single inbox.
 */
export const passwordResetLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: (req: Request) => String(req.body?.email ?? '').toLowerCase() || 'anonymous',
  message: { error: 'Too many password reset requests. Try again in an hour.' },
});

/** Moderate — general authenticated API traffic. */
export const apiLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 1000,
  max: 100,
  message: { error: 'Rate limit exceeded.' },
});

/** File uploads — bounded well below the general limit since each request is heavy. */
export const uploadLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'Upload rate limit exceeded.' },
});
