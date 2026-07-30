import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes, randomUUID } from 'crypto';
import { sendEmail } from '../config/email';
import { passwordResetEmail, welcomeEmail } from '../emails/templates';
import logger from '../utils/logger';
import db from '../config/database';
import { getRedisClient } from '../config/redis';
import { JWT_SECRET } from '../config/secrets';
import { AppError } from '../middleware/errorHandler';
import { getClientIp } from '../utils/requestContext';

const JWT_EXPIRY = process.env.JWT_EXPIRY || '15m';
const REFRESH_TOKEN_EXPIRY = process.env.REFRESH_TOKEN_EXPIRY || '7d';
const PASSWORD_SALT_ROUNDS = 10;
const RESET_TOKEN_TTL_SECONDS = 3600;
/** Matches REFRESH_TOKEN_EXPIRY's ceiling — no token outlives this, so the marker need not either. */
const USER_INVALIDATION_TTL_SECONDS = 7 * 24 * 60 * 60;

const log = logger.child({ module: 'auth.service' });

const refreshTokenKey = (jti: string) => `auth:refresh:${jti}`;
const blacklistKey = (jti: string) => `auth:blacklist:${jti}`;
const resetTokenKey = (token: string) => `auth:reset:${token}`;
/** Set on password reset to force every existing session for that user to re-authenticate. */
const userInvalidatedKey = (userId: string) => `auth:user_invalidated:${userId}`;

export interface AccessTokenPayload extends jwt.JwtPayload {
  sub: string;
  organizationId: string;
  roles: string[];
  jti: string;
  type: 'access';
}

export interface RefreshTokenPayload extends jwt.JwtPayload {
  sub: string;
  organizationId: string;
  jti: string;
  type: 'refresh';
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface SafeUser {
  id: string;
  organization_id: string;
  email: string;
  first_name: string;
  last_name: string;
  status: string;
  roles: string[];
}

interface LoginParams {
  email: string;
  password: string;
  organizationSlug: string;
}

function parseExpiryToSeconds(expiry: string): number {
  const match = /^(\d+)\s*(s|m|h|d)$/i.exec(expiry.trim());
  if (!match) {
    const asNumber = Number(expiry);
    if (!Number.isNaN(asNumber)) return asNumber;
    throw new Error(`Invalid expiry format: ${expiry}`);
  }
  const value = Number(match[1]);
  const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return value * multipliers[match[2].toLowerCase()];
}

function toSafeUser(user: Record<string, unknown>, roles: string[]): SafeUser {
  return {
    id: user.id as string,
    organization_id: user.organization_id as string,
    email: user.email as string,
    first_name: user.first_name as string,
    last_name: user.last_name as string,
    status: user.status as string,
    roles,
  };
}

async function issueTokens(params: { userId: string; organizationId: string; roles: string[] }): Promise<AuthTokens> {
  const redis = await getRedisClient();
  const accessJti = randomUUID();
  const refreshJti = randomUUID();

  const accessToken = jwt.sign(
    {
      sub: params.userId,
      organizationId: params.organizationId,
      roles: params.roles,
      jti: accessJti,
      type: 'access',
    } satisfies AccessTokenPayload,
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY as jwt.SignOptions['expiresIn'] }
  );

  const refreshToken = jwt.sign(
    {
      sub: params.userId,
      organizationId: params.organizationId,
      jti: refreshJti,
      type: 'refresh',
    } satisfies RefreshTokenPayload,
    JWT_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRY as jwt.SignOptions['expiresIn'] }
  );

  const refreshTtlSeconds = parseExpiryToSeconds(REFRESH_TOKEN_EXPIRY);
  await redis.set(refreshTokenKey(refreshJti), params.userId, { EX: refreshTtlSeconds });

  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: parseExpiryToSeconds(JWT_EXPIRY),
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
}

export async function login({ email, password, organizationSlug }: LoginParams): Promise<{ user: SafeUser; tokens: AuthTokens }> {
  if (!email || !password || !organizationSlug) {
    throw new AppError('email, password, and organizationSlug are required', 400);
  }

  const organization = await db('organizations').where({ slug: organizationSlug }).first();
  if (!organization || organization.status !== 'active') {
    throw new AppError('Invalid credentials', 401);
  }

  const user = await db('users')
    .where({ organization_id: organization.id, email: email.toLowerCase() })
    .first();
  if (!user) {
    throw new AppError('Invalid credentials', 401);
  }
  if (user.status !== 'active') {
    throw new AppError('Account is not active', 403);
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches) {
    throw new AppError('Invalid credentials', 401);
  }

  const roles: string[] = await db('user_roles').where({ user_id: user.id }).pluck('role');

  const tokens = await issueTokens({ userId: user.id, organizationId: organization.id, roles });

  await db('users').where({ id: user.id }).update({ last_login_at: new Date() });

  return { user: toSafeUser(user, roles), tokens };
}

export async function refresh(refreshToken: string): Promise<AuthTokens> {
  if (!refreshToken) {
    throw new AppError('refreshToken is required', 400);
  }

  let payload: RefreshTokenPayload;
  try {
    payload = jwt.verify(refreshToken, JWT_SECRET) as RefreshTokenPayload;
  } catch {
    throw new AppError('Invalid or expired refresh token', 401);
  }

  if (payload.type !== 'refresh') {
    throw new AppError('Invalid token type', 401);
  }

  const redis = await getRedisClient();
  const storedUserId = await redis.get(refreshTokenKey(payload.jti));
  if (!storedUserId || storedUserId !== payload.sub) {
    throw new AppError('Refresh token has been revoked', 401);
  }

  // Rotate: a refresh token is single-use.
  await redis.del(refreshTokenKey(payload.jti));

  const roles: string[] = await db('user_roles').where({ user_id: payload.sub }).pluck('role');

  return issueTokens({ userId: payload.sub, organizationId: payload.organizationId, roles });
}

export async function logout(params: { accessToken: string; refreshToken?: string }): Promise<void> {
  const { accessToken, refreshToken } = params;
  if (!accessToken) {
    throw new AppError('accessToken is required', 400);
  }

  let payload: AccessTokenPayload;
  try {
    payload = jwt.verify(accessToken, JWT_SECRET) as AccessTokenPayload;
  } catch {
    throw new AppError('Invalid or expired access token', 401);
  }

  const redis = await getRedisClient();
  const remainingTtlSeconds = payload.exp ? payload.exp - Math.floor(Date.now() / 1000) : parseExpiryToSeconds(JWT_EXPIRY);
  if (remainingTtlSeconds > 0) {
    await redis.set(blacklistKey(payload.jti), '1', { EX: remainingTtlSeconds });
  }

  if (refreshToken) {
    try {
      const refreshPayload = jwt.verify(refreshToken, JWT_SECRET) as RefreshTokenPayload;
      await redis.del(refreshTokenKey(refreshPayload.jti));
    } catch {
      // Refresh token already invalid/expired — access token revocation above still applies.
    }
  }
}

/** Derives a URL-safe organization slug from a display name. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export interface SignupParams {
  orgName: string;
  orgSlug?: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

/**
 * Provisions a new tenant: organization + admin user + role, in one transaction.
 * Previously there was no path to create an organization at all outside direct SQL.
 */
export async function signup(params: SignupParams): Promise<{
  user: SafeUser;
  organization: { id: string; name: string; slug: string };
  tokens: AuthTokens;
}> {
  const slug = slugify(params.orgSlug || params.orgName);
  if (slug.length < 3) {
    throw new AppError('Organization identifier must be at least 3 characters', 400);
  }

  const email = params.email.toLowerCase().trim();

  const existingOrg = await db('organizations').where({ slug }).first();
  if (existingOrg) {
    throw new AppError(`The organization identifier "${slug}" is already taken`, 409);
  }

  const passwordHash = await hashPassword(params.password);

  const { user, organization, roles } = await db.transaction(async (trx) => {
    let createdOrg;
    try {
      [createdOrg] = await trx('organizations').insert({ name: params.orgName.trim(), slug, status: 'active' }).returning('*');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      // Another signup claimed the slug between the check above and this insert.
      if (err?.code === '23505') {
        throw new AppError(`The organization identifier "${slug}" is already taken`, 409);
      }
      throw err;
    }

    const [createdUser] = await trx('users')
      .insert({
        organization_id: createdOrg.id,
        email,
        password_hash: passwordHash,
        first_name: params.firstName.trim(),
        last_name: params.lastName.trim(),
        status: 'active',
      })
      .returning('*');

    // The first user of a new organization is necessarily its administrator.
    await trx('user_roles').insert({ organization_id: createdOrg.id, user_id: createdUser.id, role: 'admin' });

    await trx('audit_log').insert({
      organization_id: createdOrg.id,
      user_id: createdUser.id,
      entity_type: 'organization',
      ip_address: getClientIp() ?? null,
      entity_id: createdOrg.id,
      action: 'organization_created',
      before_state: null,
      after_state: { name: createdOrg.name, slug: createdOrg.slug },
    });

    return { user: createdUser, organization: createdOrg, roles: ['admin'] };
  });

  const tokens = await issueTokens({ userId: user.id, organizationId: organization.id, roles });

  // After commit — a failed welcome email must not undo a created account.
  const rendered = welcomeEmail({
    name: `${user.first_name} ${user.last_name}`.trim(),
    orgName: organization.name,
    orgSlug: organization.slug,
  });
  await sendEmail({ to: user.email, ...rendered });

  log.info({ organizationId: organization.id, slug: organization.slug, userId: user.id }, 'Organization provisioned');

  return {
    user: toSafeUser(user, roles),
    organization: { id: organization.id, name: organization.name, slug: organization.slug },
    tokens,
  };
}

/** True when the slug is free — powers the signup form's live availability hint. */
export async function isOrgSlugAvailable(slug: string): Promise<boolean> {
  const normalized = slugify(slug);
  if (normalized.length < 3) return false;
  const existing = await db('organizations').where({ slug: normalized }).first();
  return !existing;
}

/**
 * Issues a password reset token. Always resolves, whether or not the account exists —
 * a different response for a real address would let anyone enumerate registered users.
 */
export async function requestPasswordReset(email: string, organizationSlug: string): Promise<void> {
  if (!email || !organizationSlug) {
    throw new AppError('email and organizationSlug are required', 400);
  }

  const organization = await db('organizations').where({ slug: organizationSlug }).first();
  if (!organization || organization.status !== 'active') {
    log.info({ organizationSlug }, 'Password reset requested for unknown organization');
    return;
  }

  const user = await db('users').where({ organization_id: organization.id, email: email.toLowerCase() }).first();
  if (!user || user.status !== 'active') {
    log.info({ organizationSlug }, 'Password reset requested for unknown or inactive user');
    return;
  }

  const token = randomBytes(32).toString('hex');
  const redis = await getRedisClient();
  await redis.set(resetTokenKey(token), JSON.stringify({ userId: user.id, organizationId: organization.id }), {
    EX: RESET_TOKEN_TTL_SECONDS,
  });

  const rendered = passwordResetEmail({
    resetUrl: `${process.env.WEB_URL || 'http://localhost:3001'}/reset-password?token=${token}`,
    expiresIn: '1 hour',
  });
  await sendEmail({ to: user.email, ...rendered });

  log.info({ userId: user.id, organizationId: organization.id }, 'Password reset email issued');
}

/**
 * Consumes a reset token and sets a new password. The token is single-use, and every
 * session predating the reset is invalidated — otherwise an attacker who already had
 * a stolen token would keep their access after the victim "recovered" the account.
 */
export async function resetPassword(token: string, newPassword: string): Promise<void> {
  if (!token || !newPassword) {
    throw new AppError('token and newPassword are required', 400);
  }
  if (newPassword.length < 8) {
    throw new AppError('Password must be at least 8 characters', 400);
  }

  const redis = await getRedisClient();
  const raw = await redis.get(resetTokenKey(token));
  if (!raw) {
    throw new AppError('Reset link is invalid, expired, or already used', 400);
  }

  const { userId } = JSON.parse(raw) as { userId: string; organizationId: string };

  const passwordHash = await hashPassword(newPassword);
  await db('users').where({ id: userId }).update({ password_hash: passwordHash, updated_at: new Date() });

  await redis.del(resetTokenKey(token));

  // Force re-authentication everywhere. Individual jtis can't be enumerated, so a
  // per-user watermark is checked on every request instead (see isUserInvalidated).
  await redis.set(userInvalidatedKey(userId), String(Math.floor(Date.now() / 1000)), { EX: USER_INVALIDATION_TTL_SECONDS });

  log.info({ userId }, 'Password reset completed; existing sessions invalidated');
}

export async function isAccessTokenBlacklisted(jti: string): Promise<boolean> {
  const redis = await getRedisClient();
  const value = await redis.get(blacklistKey(jti));
  return value !== null;
}

/**
 * True when the user has reset their password since this token was issued.
 * Password reset can't enumerate and blacklist every outstanding jti, so it sets a
 * single per-user marker instead and every request checks it.
 */
export async function isUserInvalidated(userId: string, tokenIssuedAt?: number): Promise<boolean> {
  const redis = await getRedisClient();
  const invalidatedAt = await redis.get(userInvalidatedKey(userId));
  if (invalidatedAt === null) {
    return false;
  }
  // Tokens issued after the invalidation (i.e. the ones handed out by the reset flow
  // itself, or a fresh login) remain valid.
  if (tokenIssuedAt !== undefined) {
    return tokenIssuedAt < Number(invalidatedAt);
  }
  return true;
}
