import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import db from '../src/config/database';
import { getRedisClient } from '../src/config/redis';
import * as authService from '../src/services/auth.service';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

const ORG = { id: 'org-1', slug: 'acme-fleet', status: 'active' };
const USER = {
  id: 'user-1',
  organization_id: 'org-1',
  email: 'sarah.chen@acmefleet.test',
  password_hash: '',
  first_name: 'Sarah',
  last_name: 'Chen',
  status: 'active',
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`. */
function queryBuilder(result: unknown) {
  const builder: any = {
    where: jest.fn(() => builder),
    andWhere: jest.fn(() => builder),
    first: jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result)),
    update: jest.fn(() => Promise.resolve(result)),
    pluck: jest.fn(() => Promise.resolve(result)),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  return builder;
}

/** In-memory fake standing in for the `redis` v4 client subset the service uses. */
function createFakeRedis() {
  const store = new Map<string, string>();
  return {
    get: jest.fn(async (key: string) => (store.has(key) ? store.get(key)! : null)),
    set: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
      return 'OK';
    }),
    del: jest.fn(async (key: string) => {
      const existed = store.delete(key);
      return existed ? 1 : 0;
    }),
    __store: store,
  };
}

const mockDb = db as unknown as jest.Mock;
const mockGetRedisClient = getRedisClient as jest.Mock;

let fakeRedis: ReturnType<typeof createFakeRedis>;
let knownPasswordHash: string;

beforeAll(async () => {
  knownPasswordHash = await bcrypt.hash('Password123!', 10);
  USER.password_hash = knownPasswordHash;
});

beforeEach(() => {
  fakeRedis = createFakeRedis();
  mockGetRedisClient.mockResolvedValue(fakeRedis);

  mockDb.mockImplementation((table: string) => {
    if (table === 'organizations') return queryBuilder(ORG);
    if (table === 'users') return queryBuilder(USER);
    if (table === 'user_roles') return queryBuilder(['fleet_manager']);
    throw new Error(`Unexpected table in test: ${table}`);
  });
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('hashPassword', () => {
  it('produces a bcrypt hash that verifies against the original password', async () => {
    const hash = await authService.hashPassword('Sup3rSecret!');
    expect(hash).not.toBe('Sup3rSecret!');
    await expect(bcrypt.compare('Sup3rSecret!', hash)).resolves.toBe(true);
  });
});

describe('login', () => {
  it('returns tokens and a safe user on valid credentials', async () => {
    const result = await authService.login({
      email: USER.email,
      password: 'Password123!',
      organizationSlug: ORG.slug,
    });

    expect(result.user).toEqual(
      expect.objectContaining({ id: USER.id, email: USER.email, roles: ['fleet_manager'] })
    );
    expect(result.user).not.toHaveProperty('password_hash');
    expect(result.tokens.tokenType).toBe('Bearer');
    expect(typeof result.tokens.accessToken).toBe('string');
    expect(typeof result.tokens.refreshToken).toBe('string');

    const decoded = jwt.verify(result.tokens.accessToken, JWT_SECRET) as any;
    expect(decoded.organizationId).toBe(ORG.id);
    expect(decoded.sub).toBe(USER.id);
    expect(decoded.type).toBe('access');
  });

  it('stores the refresh token jti in redis so it can later be revoked', async () => {
    const result = await authService.login({
      email: USER.email,
      password: 'Password123!',
      organizationSlug: ORG.slug,
    });

    const decoded = jwt.verify(result.tokens.refreshToken, JWT_SECRET) as any;
    expect(fakeRedis.__store.get(`auth:refresh:${decoded.jti}`)).toBe(USER.id);
  });

  it('rejects an unknown organization slug', async () => {
    mockDb.mockImplementation((table: string) => {
      if (table === 'organizations') return queryBuilder(undefined);
      return queryBuilder(undefined);
    });

    await expect(
      authService.login({ email: USER.email, password: 'Password123!', organizationSlug: 'nope' })
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects when the user does not exist in that organization', async () => {
    mockDb.mockImplementation((table: string) => {
      if (table === 'organizations') return queryBuilder(ORG);
      if (table === 'users') return queryBuilder(undefined);
      return queryBuilder(undefined);
    });

    await expect(
      authService.login({ email: 'nobody@acmefleet.test', password: 'Password123!', organizationSlug: ORG.slug })
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects a disabled user account', async () => {
    mockDb.mockImplementation((table: string) => {
      if (table === 'organizations') return queryBuilder(ORG);
      if (table === 'users') return queryBuilder({ ...USER, status: 'disabled' });
      return queryBuilder(['fleet_manager']);
    });

    await expect(
      authService.login({ email: USER.email, password: 'Password123!', organizationSlug: ORG.slug })
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('rejects an incorrect password', async () => {
    await expect(
      authService.login({ email: USER.email, password: 'WrongPassword!', organizationSlug: ORG.slug })
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects when required fields are missing', async () => {
    await expect(
      authService.login({ email: '', password: '', organizationSlug: '' })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('refresh', () => {
  it('rotates a valid refresh token into a new token pair', async () => {
    const { tokens } = await authService.login({
      email: USER.email,
      password: 'Password123!',
      organizationSlug: ORG.slug,
    });
    const oldDecoded = jwt.verify(tokens.refreshToken, JWT_SECRET) as any;

    const rotated = await authService.refresh(tokens.refreshToken);

    expect(rotated.accessToken).not.toBe(tokens.accessToken);
    expect(rotated.refreshToken).not.toBe(tokens.refreshToken);
    // Old refresh token jti must be gone (single use / rotation).
    expect(fakeRedis.__store.has(`auth:refresh:${oldDecoded.jti}`)).toBe(false);
  });

  it('rejects a refresh token that has already been used/revoked', async () => {
    const { tokens } = await authService.login({
      email: USER.email,
      password: 'Password123!',
      organizationSlug: ORG.slug,
    });

    await authService.refresh(tokens.refreshToken);

    await expect(authService.refresh(tokens.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects an access token presented as a refresh token', async () => {
    const { tokens } = await authService.login({
      email: USER.email,
      password: 'Password123!',
      organizationSlug: ORG.slug,
    });

    await expect(authService.refresh(tokens.accessToken)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects a malformed token', async () => {
    await expect(authService.refresh('not-a-real-token')).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe('logout', () => {
  it('blacklists the access token so it is rejected afterward', async () => {
    const { tokens } = await authService.login({
      email: USER.email,
      password: 'Password123!',
      organizationSlug: ORG.slug,
    });
    const decoded = jwt.verify(tokens.accessToken, JWT_SECRET) as any;

    await expect(authService.isAccessTokenBlacklisted(decoded.jti)).resolves.toBe(false);

    await authService.logout({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });

    await expect(authService.isAccessTokenBlacklisted(decoded.jti)).resolves.toBe(true);
  });

  it('also revokes the associated refresh token', async () => {
    const { tokens } = await authService.login({
      email: USER.email,
      password: 'Password123!',
      organizationSlug: ORG.slug,
    });
    const refreshDecoded = jwt.verify(tokens.refreshToken, JWT_SECRET) as any;

    await authService.logout({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });

    expect(fakeRedis.__store.has(`auth:refresh:${refreshDecoded.jti}`)).toBe(false);
    await expect(authService.refresh(tokens.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects an invalid access token', async () => {
    await expect(authService.logout({ accessToken: 'garbage' })).rejects.toMatchObject({ statusCode: 401 });
  });
});
