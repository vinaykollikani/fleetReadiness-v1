jest.mock('../src/config/database');

import db from '../src/config/database';
import * as userService from '../src/services/user.service';

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const ACTOR_ID = 'actor-1';
const TARGET_USER_ID = 'target-1';

const BASE_USER = {
  id: TARGET_USER_ID,
  first_name: 'Sarah',
  last_name: 'Chen',
  email: 'sarah.chen@acmefleet.test',
  status: 'active',
  created_at: new Date('2026-01-01T00:00:00Z'),
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = ['where', 'andWhere', 'whereIn', 'orderBy', 'limit', 'offset', 'select'];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.count = jest.fn(() => builder);
  builder.insert = jest.fn(() => builder);
  builder.del = jest.fn(() => Promise.resolve(1));
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
  builder.returning = jest.fn(() => Promise.resolve(result));
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const mockDb = db as unknown as jest.Mock & { transaction: jest.Mock };

function mockTables(map: Record<string, () => unknown>) {
  mockDb.mockImplementation((table: string) => {
    const builder = map[table];
    if (!builder) throw new Error(`Unexpected table in test: ${table}`);
    return builder();
  });
}

beforeEach(() => {
  // db.transaction(cb) is mocked to just run the callback against the same mocked
  // db — the mocked table map has no real transactional semantics either way, so
  // routing a transaction through it is a faithful stand-in.
  mockDb.transaction = jest.fn((callback: (trx: unknown) => unknown) => callback(mockDb));
});

afterEach(() => {
  jest.clearAllMocks();
  mockDb.mockReset();
});

describe('getUsers', () => {
  it('attaches the earliest-assigned role to each user', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([BASE_USER]);
    const roleRows = [
      { user_id: TARGET_USER_ID, role: 'fleet_manager' },
      { user_id: TARGET_USER_ID, role: 'admin' },
    ];
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder).mockImplementationOnce(() => queryBuilder(roleRows));

    const result = await userService.getUsers(ORG_ID, {});

    expect(result.data[0].role).toBe('fleet_manager');
    expect(result.data[0].email).toBe('sarah.chen@acmefleet.test');
  });

  it('returns role: null for a user with no assigned role', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([BASE_USER]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder).mockImplementationOnce(() => queryBuilder([]));

    const result = await userService.getUsers(ORG_ID, {});

    expect(result.data[0].role).toBeNull();
  });

  it('scopes results to the requesting organization (multi-tenant isolation)', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await userService.getUsers(OTHER_ORG_ID, {});

    expect(countBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
    expect(dataBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
  });

  it('paginates using page/limit', async () => {
    const countBuilder = queryBuilder({ count: '50' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    const result = await userService.getUsers(ORG_ID, { page: 2, limit: 10 });

    expect(dataBuilder.limit).toHaveBeenCalledWith(10);
    expect(dataBuilder.offset).toHaveBeenCalledWith(10);
    expect(result.pagination).toEqual({ page: 2, limit: 10, total: 50, totalPages: 5 });
  });
});

describe('updateUserRole', () => {
  it('rejects changing your own role with 400', async () => {
    await expect(userService.updateUserRole(ORG_ID, ACTOR_ID, ACTOR_ID, 'admin')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejects a target user outside the organization with 404', async () => {
    mockTables({ users: () => queryBuilder(undefined) });

    await expect(userService.updateUserRole(OTHER_ORG_ID, ACTOR_ID, TARGET_USER_ID, 'admin')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('replaces existing roles and writes an audit_log entry', async () => {
    const userRolesBuilder = queryBuilder([{ role: 'viewer' }]);
    const auditBuilder = queryBuilder([]);
    mockTables({ users: () => queryBuilder(BASE_USER), user_roles: () => userRolesBuilder, audit_log: () => auditBuilder });

    const result = await userService.updateUserRole(ORG_ID, ACTOR_ID, TARGET_USER_ID, 'fleet_manager');

    expect(userRolesBuilder.del).toHaveBeenCalled();
    expect(userRolesBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: TARGET_USER_ID, role: 'fleet_manager' }));
    expect(auditBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ action: 'user_role_updated', entity_type: 'user' }));
    expect(result.role).toBe('fleet_manager');
  });
});
