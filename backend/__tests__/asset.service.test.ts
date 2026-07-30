jest.mock('../src/config/database');

import db from '../src/config/database';
import * as assetService from '../src/services/asset.service';

const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const ASSET_ID = 'asset-1';

const BASE_ASSET = {
  id: ASSET_ID,
  organization_id: ORG_ID,
  code: 'DRONE-001',
  name: 'Phantom 4',
  asset_type: 'drone',
  status: 'active',
  location_id: null,
  deleted_at: null,
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown, opts: { returningRejects?: unknown } = {}) {
  const builder: any = {};
  const chainMethods = [
    'where',
    'andWhere',
    'orWhere',
    'whereNull',
    'whereIn',
    'whereILike',
    'orWhereILike',
    'orderBy',
    'limit',
    'offset',
    'select',
  ];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.count = jest.fn(() => builder);
  builder.insert = jest.fn(() => builder);
  builder.update = jest.fn(() => builder);
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
  builder.returning = opts.returningRejects
    ? jest.fn(() => Promise.reject(opts.returningRejects))
    : jest.fn(() => Promise.resolve(result));
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const mockDb = db as unknown as jest.Mock;

function mockTables(map: Record<string, () => unknown>) {
  mockDb.mockImplementation((table: string) => {
    const builder = map[table];
    if (!builder) throw new Error(`Unexpected table in test: ${table}`);
    return builder();
  });
}

afterEach(() => {
  jest.clearAllMocks();
});

describe('createAsset', () => {
  it('creates an asset, writes an audit_log entry, and attaches readiness', async () => {
    const created = { ...BASE_ASSET, status: 'active' };
    const assetsBuilder = queryBuilder([created]);
    const auditBuilder = queryBuilder([]);
    mockTables({ assets: () => assetsBuilder, audit_log: () => auditBuilder });

    const result = await assetService.createAsset(ORG_ID, USER_ID, {
      code: 'DRONE-001',
      name: 'Phantom 4',
      asset_type: 'drone',
      status: 'active',
    });

    expect(assetsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'DRONE-001', organization_id: ORG_ID, status: 'active' })
    );
    expect(auditBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'create', entity_type: 'asset', entity_id: ASSET_ID, before_state: null })
    );
    expect(result.readiness).toEqual({ code: 'ready', color: '#10b981' });
  });

  it('defaults status to "new" (caution) when not provided', async () => {
    const created = { ...BASE_ASSET, status: 'new' };
    const assetsBuilder = queryBuilder([created]);
    mockTables({ assets: () => assetsBuilder, audit_log: () => queryBuilder([]) });

    const result = await assetService.createAsset(ORG_ID, USER_ID, {
      code: 'DRONE-002',
      name: 'Phantom 5',
      asset_type: 'drone',
    });

    expect(assetsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ status: 'new' }));
    expect(result.readiness).toEqual({ code: 'caution', color: '#f59e0b' });
  });

  it('maps a duplicate asset code (Postgres 23505) to a 409 AppError', async () => {
    const assetsBuilder = queryBuilder(null, { returningRejects: { code: '23505' } });
    mockTables({ assets: () => assetsBuilder, audit_log: () => queryBuilder([]) });

    await expect(
      assetService.createAsset(ORG_ID, USER_ID, { code: 'DRONE-001', name: 'Dup', asset_type: 'drone' })
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('listAssets', () => {
  it('returns paginated data with default paging', async () => {
    const countBuilder = queryBuilder({ count: '2' });
    const dataBuilder = queryBuilder([BASE_ASSET, { ...BASE_ASSET, id: 'asset-2', status: 'maintenance' }]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    const result = await assetService.listAssets({ organizationId: ORG_ID });

    expect(result.pagination).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    expect(result.data).toHaveLength(2);
    expect(result.data[0].readiness.code).toBe('ready');
    expect(result.data[1].readiness.code).toBe('caution');
  });

  it('applies status/type/manufacturer/location/search filters', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await assetService.listAssets({
      organizationId: ORG_ID,
      status: 'active',
      assetType: 'drone',
      manufacturer: 'DJI',
      locationId: 'loc-1',
      search: 'phantom',
      page: 2,
      limit: 5,
    });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ status: 'active' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ asset_type: 'drone' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ manufacturer: 'DJI' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ location_id: 'loc-1' });
    expect(dataBuilder.offset).toHaveBeenCalledWith(5); // (page 2 - 1) * limit 5
    expect(dataBuilder.limit).toHaveBeenCalledWith(5);
  });

  it('reports zero total pages when there are no results', async () => {
    mockDb.mockImplementationOnce(() => queryBuilder({ count: '0' })).mockImplementationOnce(() => queryBuilder([]));

    const result = await assetService.listAssets({ organizationId: ORG_ID });

    expect(result.pagination.totalPages).toBe(0);
  });
});

describe('getAssetById', () => {
  it('returns the asset with components and readiness', async () => {
    const components = [{ id: 'comp-1', asset_id: ASSET_ID, name: 'Battery' }];
    mockTables({
      assets: () => queryBuilder(BASE_ASSET),
      asset_components: () => queryBuilder(components),
    });

    const result = await assetService.getAssetById(ORG_ID, ASSET_ID);

    expect(result.components).toEqual(components);
    expect(result.readiness).toEqual({ code: 'ready', color: '#10b981' });
  });

  it('throws a 404 AppError when the asset does not exist (or is deleted)', async () => {
    mockTables({ assets: () => queryBuilder(undefined) });

    await expect(assetService.getAssetById(ORG_ID, 'missing')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('updateAsset', () => {
  it('updates the asset and writes a before/after audit_log entry', async () => {
    const updated = { ...BASE_ASSET, status: 'maintenance' };
    const assetsBuilder = queryBuilder(BASE_ASSET);
    // First call (existence check) resolves BASE_ASSET via `.first()`; the update
    // chain resolves `updated` via `.returning()` on the same mocked builder.
    assetsBuilder.returning = jest.fn(() => Promise.resolve([updated]));
    const auditBuilder = queryBuilder([]);
    mockTables({ assets: () => assetsBuilder, audit_log: () => auditBuilder });

    const result = await assetService.updateAsset(ORG_ID, USER_ID, ASSET_ID, { status: 'maintenance' });

    expect(assetsBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'maintenance' }));
    expect(auditBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'update', before_state: BASE_ASSET, after_state: updated })
    );
    expect(result.readiness.code).toBe('caution');
  });

  it('throws a 404 AppError when the asset does not exist', async () => {
    mockTables({ assets: () => queryBuilder(undefined) });

    await expect(assetService.updateAsset(ORG_ID, USER_ID, 'missing', { name: 'x' })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('softDeleteAsset', () => {
  it('sets deleted_at and writes a delete audit_log entry', async () => {
    const assetsBuilder = queryBuilder(BASE_ASSET);
    const auditBuilder = queryBuilder([]);
    mockTables({ assets: () => assetsBuilder, audit_log: () => auditBuilder });

    await assetService.softDeleteAsset(ORG_ID, USER_ID, ASSET_ID);

    expect(assetsBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ deleted_at: expect.any(Date) }));
    expect(auditBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'delete', before_state: BASE_ASSET, after_state: null })
    );
  });

  it('throws a 404 AppError when the asset does not exist (or is already deleted)', async () => {
    mockTables({ assets: () => queryBuilder(undefined) });

    await expect(assetService.softDeleteAsset(ORG_ID, USER_ID, 'missing')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('getAssetLifecycle', () => {
  it('returns audit events ordered with user attribution attached', async () => {
    const events = [
      { id: 'evt-1', action: 'create', before_state: null, after_state: BASE_ASSET, created_at: new Date('2026-01-01'), user_id: USER_ID },
      { id: 'evt-2', action: 'update', before_state: BASE_ASSET, after_state: { ...BASE_ASSET, status: 'maintenance' }, created_at: new Date('2026-01-02'), user_id: null },
    ];
    const user = { id: USER_ID, first_name: 'Sarah', last_name: 'Chen', email: 'sarah@acmefleet.test' };
    mockTables({
      assets: () => queryBuilder(BASE_ASSET),
      audit_log: () => queryBuilder(events),
      users: () => queryBuilder([user]),
    });

    const result = await assetService.getAssetLifecycle(ORG_ID, ASSET_ID);

    expect(result).toHaveLength(2);
    expect(result[0].performed_by).toEqual(user);
    expect(result[1].performed_by).toBeNull();
  });

  it('skips the users lookup when no event has a user_id', async () => {
    const events = [{ id: 'evt-1', action: 'create', before_state: null, after_state: BASE_ASSET, created_at: new Date(), user_id: null }];
    const usersBuilder = queryBuilder([]);
    mockTables({ assets: () => queryBuilder(BASE_ASSET), audit_log: () => queryBuilder(events), users: () => usersBuilder });

    const result = await assetService.getAssetLifecycle(ORG_ID, ASSET_ID);

    expect(result[0].performed_by).toBeNull();
    expect(mockDb).not.toHaveBeenCalledWith('users');
  });

  it('throws a 404 AppError when the asset does not exist, even ignoring soft-delete', async () => {
    mockTables({ assets: () => queryBuilder(undefined) });

    await expect(assetService.getAssetLifecycle(ORG_ID, 'missing')).rejects.toMatchObject({ statusCode: 404 });
  });
});
