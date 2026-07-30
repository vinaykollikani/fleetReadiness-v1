jest.mock('../src/config/database');
jest.mock('../src/config/s3');

import db from '../src/config/database';
import { uploadPhoto } from '../src/config/s3';
import * as defectService from '../src/services/defect.service';

const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const DEFECT_ID = 'defect-1';
const ASSET_ID = 'asset-1';

const BASE_ASSET = { id: ASSET_ID, organization_id: ORG_ID, code: 'DRONE-001', deleted_at: null };

const BASE_DEFECT = {
  id: DEFECT_ID,
  organization_id: ORG_ID,
  asset_id: ASSET_ID,
  reported_by: USER_ID,
  title: 'Battery not holding charge',
  description: 'Drains within minutes',
  initial_diagnosis: null,
  severity: 'high',
  status: 'open',
  merged_into_defect_id: null,
  photo_urls: [],
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown, opts: { returningRejects?: unknown } = {}) {
  const builder: any = {};
  const chainMethods = ['where', 'andWhere', 'whereNull', 'whereIn', 'whereILike', 'orderBy', 'orderByRaw', 'limit', 'offset', 'select'];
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
const mockUploadPhoto = uploadPhoto as jest.Mock;

function mockTables(map: Record<string, () => unknown>) {
  mockDb.mockImplementation((table: string) => {
    const builder = map[table];
    if (!builder) throw new Error(`Unexpected table in test: ${table}`);
    return builder();
  });
}

afterEach(() => {
  jest.clearAllMocks();
  // clearAllMocks() only clears call history, not a persisted mockImplementation
  // (e.g. from an earlier mockTables() call) — reset it explicitly so tests can't
  // leak table-routing behavior into later tests once their mockImplementationOnce queue empties.
  mockDb.mockReset();
  mockUploadPhoto.mockReset();
});

describe('createDefect', () => {
  it('rejects when the asset does not belong to the organization', async () => {
    mockTables({ assets: () => queryBuilder(undefined) });

    await expect(
      defectService.createDefect(ORG_ID, USER_ID, {
        asset_id: ASSET_ID,
        title: 'Broken fan',
        severity: 'medium',
      })
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });

  it('creates a defect with status "open" and no photos when none are provided', async () => {
    const created = { ...BASE_DEFECT };
    mockTables({
      assets: () => queryBuilder(BASE_ASSET),
      defects: () => queryBuilder([created]),
      audit_log: () => queryBuilder([]),
    });

    const result = await defectService.createDefect(ORG_ID, USER_ID, {
      asset_id: ASSET_ID,
      title: 'Battery not holding charge',
      description: 'Drains within minutes',
      severity: 'high',
    });

    expect(mockUploadPhoto).not.toHaveBeenCalled();
    expect(result.status).toBe('open');
    expect(result.severityDisplay).toEqual({ code: 'high', color: '#f97316' });
  });

  it('uploads each photo to S3 and stores the returned URLs', async () => {
    mockUploadPhoto.mockResolvedValueOnce('https://s3.test/defects/org-1/photo1.jpg').mockResolvedValueOnce('https://s3.test/defects/org-1/photo2.jpg');
    const created = { ...BASE_DEFECT, photo_urls: ['https://s3.test/defects/org-1/photo1.jpg', 'https://s3.test/defects/org-1/photo2.jpg'] };
    const defectsBuilder = queryBuilder([created]);
    mockTables({
      assets: () => queryBuilder(BASE_ASSET),
      defects: () => defectsBuilder,
      audit_log: () => queryBuilder([]),
    });

    const photos = [
      { buffer: Buffer.from('a'), originalname: 'photo1.jpg', mimetype: 'image/jpeg', size: 1 },
      { buffer: Buffer.from('b'), originalname: 'photo2.jpg', mimetype: 'image/jpeg', size: 1 },
    ];

    const result = await defectService.createDefect(ORG_ID, USER_ID, {
      asset_id: ASSET_ID,
      title: 'Cracked propeller',
      severity: 'critical',
      photos,
    });

    expect(mockUploadPhoto).toHaveBeenCalledTimes(2);
    expect(defectsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        // Must be a JSON string, not a bare array — pg serializes bare arrays as a
        // Postgres array literal ({a,b}), which is invalid input for a jsonb column.
        photo_urls: JSON.stringify(['https://s3.test/defects/org-1/photo1.jpg', 'https://s3.test/defects/org-1/photo2.jpg']),
        status: 'open',
        reported_by: USER_ID,
      })
    );
    expect(result.photo_urls).toHaveLength(2);
  });

  it('maps an S3 upload failure to a 502 AppError', async () => {
    mockUploadPhoto.mockRejectedValue(new Error('network error'));
    mockTables({ assets: () => queryBuilder(BASE_ASSET) });

    await expect(
      defectService.createDefect(ORG_ID, USER_ID, {
        asset_id: ASSET_ID,
        title: 'Cracked propeller',
        severity: 'critical',
        photos: [{ buffer: Buffer.from('a'), originalname: 'photo1.jpg', mimetype: 'image/jpeg', size: 1 }],
      })
    ).rejects.toMatchObject({ statusCode: 502 });
  });
});

describe('getDefects', () => {
  it('returns paginated data with severity display, reporter, and asset attached', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([BASE_DEFECT]);
    const reporter = { id: USER_ID, first_name: 'Sarah', last_name: 'Chen' };
    const usersBuilder = queryBuilder([reporter]);
    const assetsBuilder = queryBuilder([BASE_ASSET]);
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => usersBuilder)
      .mockImplementationOnce(() => assetsBuilder);

    const result = await defectService.getDefects(ORG_ID);

    expect(result.pagination).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
    expect(result.data[0].severityDisplay).toEqual({ code: 'high', color: '#f97316' });
    expect(result.data[0].reporter).toEqual(reporter);
    expect(result.data[0].asset).toEqual(BASE_ASSET);
    expect(usersBuilder.whereIn).toHaveBeenCalledWith('id', [USER_ID]);
    expect(assetsBuilder.whereIn).toHaveBeenCalledWith('id', [ASSET_ID]);
  });

  it('skips the users lookup when no row has a reporter', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([{ ...BASE_DEFECT, reported_by: null }]);
    const assetsBuilder = queryBuilder([BASE_ASSET]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder).mockImplementationOnce(() => assetsBuilder);

    const result = await defectService.getDefects(ORG_ID);

    expect(result.data[0].reporter).toBeNull();
    expect(mockDb).not.toHaveBeenCalledWith('users');
  });

  it('applies status/severity/asset/reporter filters', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await defectService.getDefects(ORG_ID, {
      status: 'open',
      severity: 'critical',
      assetId: ASSET_ID,
      reportedBy: USER_ID,
      page: 2,
      limit: 5,
    });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ status: 'open' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ severity: 'critical' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ asset_id: ASSET_ID });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ reported_by: USER_ID });
    expect(dataBuilder.offset).toHaveBeenCalledWith(5);
    expect(dataBuilder.limit).toHaveBeenCalledWith(5);
  });

  it('applies a search filter as an andWhere callback', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await defectService.getDefects(ORG_ID, { search: 'battery' });

    expect(countBuilder.andWhere).toHaveBeenCalledWith(expect.any(Function));
  });

  it('sorts by created_at honoring sortOrder', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await defectService.getDefects(ORG_ID, { sortOrder: 'asc' });

    expect(dataBuilder.orderBy).toHaveBeenCalledWith('created_at', 'asc');
  });

  it('sorts by status using a plain orderBy', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await defectService.getDefects(ORG_ID, { sortBy: 'status', sortOrder: 'asc' });

    expect(dataBuilder.orderBy).toHaveBeenCalledWith('status', 'asc');
  });

  it('sorts by severity using a ranked orderByRaw, not alphabetical order', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await defectService.getDefects(ORG_ID, { sortBy: 'severity', sortOrder: 'desc' });

    expect(dataBuilder.orderByRaw).toHaveBeenCalledWith(expect.stringContaining('desc'));
    expect(dataBuilder.orderBy).not.toHaveBeenCalled();
  });

  it('falls back to created_at for an unrecognized sortBy value', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await defectService.getDefects(ORG_ID, { sortBy: 'asset_id' as never });

    expect(dataBuilder.orderBy).toHaveBeenCalledWith('created_at', 'desc');
  });
});

describe('getDefectById', () => {
  it('returns the defect with asset, reporter, audit trail, and no linked case', async () => {
    const asset = { id: ASSET_ID, code: 'DRONE-001', name: 'Phantom 4', asset_type: 'drone', status: 'active' };
    const reporter = { id: USER_ID, first_name: 'Sarah', last_name: 'Chen', email: 'sarah@acmefleet.test' };
    const auditEvents = [{ id: 'evt-1', action: 'create' }];
    mockTables({
      defects: () => queryBuilder(BASE_DEFECT),
      assets: () => queryBuilder(asset),
      users: () => queryBuilder(reporter),
      audit_log: () => queryBuilder(auditEvents),
      maintenance_cases: () => queryBuilder(undefined),
    });

    const result = await defectService.getDefectById(ORG_ID, DEFECT_ID);

    expect(result.asset).toEqual(asset);
    expect(result.reporter).toEqual(reporter);
    expect(result.auditTrail).toEqual(auditEvents);
    expect(result.severityDisplay).toEqual({ code: 'high', color: '#f97316' });
    expect(result.case).toBeNull();
  });

  it('returns a null reporter when reported_by is null', async () => {
    const anonymousDefect = { ...BASE_DEFECT, reported_by: null };
    mockTables({
      defects: () => queryBuilder(anonymousDefect),
      assets: () => queryBuilder({ id: ASSET_ID }),
      audit_log: () => queryBuilder([]),
      maintenance_cases: () => queryBuilder(undefined),
    });

    const result = await defectService.getDefectById(ORG_ID, DEFECT_ID);

    expect(result.reporter).toBeNull();
    expect(mockDb).not.toHaveBeenCalledWith('users');
  });

  it('includes the linked case when one exists', async () => {
    const linkedCase = { id: 'case-1', case_number: 'CASE-0001', status: 'assigned' };
    mockTables({
      defects: () => queryBuilder(BASE_DEFECT),
      assets: () => queryBuilder({ id: ASSET_ID }),
      users: () => queryBuilder({ id: USER_ID, first_name: 'Sarah', last_name: 'Chen', email: 'sarah@acmefleet.test' }),
      audit_log: () => queryBuilder([]),
      maintenance_cases: () => queryBuilder(linkedCase),
    });

    const result = await defectService.getDefectById(ORG_ID, DEFECT_ID);

    expect(result.case).toEqual(linkedCase);
  });

  it('throws a 404 AppError when the defect does not exist', async () => {
    mockTables({ defects: () => queryBuilder(undefined) });

    await expect(defectService.getDefectById(ORG_ID, 'missing')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('updateDefect', () => {
  it('transitions open -> closed and records initial_diagnosis', async () => {
    const updated = { ...BASE_DEFECT, status: 'closed', initial_diagnosis: 'Cell degradation' };
    const defectsBuilder = queryBuilder(BASE_DEFECT);
    defectsBuilder.returning = jest.fn(() => Promise.resolve([updated]));
    mockTables({ defects: () => defectsBuilder, audit_log: () => queryBuilder([]) });

    const result = await defectService.updateDefect(ORG_ID, USER_ID, DEFECT_ID, {
      status: 'closed',
      initial_diagnosis: 'Cell degradation',
    });

    expect(defectsBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'closed', initial_diagnosis: 'Cell degradation' })
    );
    expect(result.status).toBe('closed');
  });

  it('rejects an illegal transition out of a terminal status', async () => {
    const closedDefect = { ...BASE_DEFECT, status: 'closed' };
    mockTables({ defects: () => queryBuilder(closedDefect) });

    await expect(defectService.updateDefect(ORG_ID, USER_ID, DEFECT_ID, { status: 'open' })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('requires merged_into_defect_id when transitioning to "merged"', async () => {
    mockTables({ defects: () => queryBuilder(BASE_DEFECT) });

    await expect(defectService.updateDefect(ORG_ID, USER_ID, DEFECT_ID, { status: 'merged' })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('rejects merging into a defect that does not exist in the organization', async () => {
    let call = 0;
    const defectsBuilder: any = {
      where: jest.fn(() => {
        call += 1;
        return { first: () => Promise.resolve(call === 1 ? BASE_DEFECT : undefined) };
      }),
    };
    mockTables({ defects: () => defectsBuilder });

    await expect(
      defectService.updateDefect(ORG_ID, USER_ID, DEFECT_ID, { status: 'merged', merged_into_defect_id: 'other-defect' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws a 404 AppError when the defect does not exist', async () => {
    mockTables({ defects: () => queryBuilder(undefined) });

    await expect(defectService.updateDefect(ORG_ID, USER_ID, 'missing', { status: 'closed' })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('linkDefectToCase', () => {
  const CASE_ID = 'case-1';

  it('links a defect to an existing case', async () => {
    const maintenanceCase = { id: CASE_ID, organization_id: ORG_ID, defect_id: null };
    const updatedCase = { ...maintenanceCase, defect_id: DEFECT_ID };
    const casesBuilder = queryBuilder(maintenanceCase);
    casesBuilder.returning = jest.fn(() => Promise.resolve([updatedCase]));
    mockTables({
      defects: () => queryBuilder(BASE_DEFECT),
      maintenance_cases: () => casesBuilder,
      audit_log: () => queryBuilder([]),
    });

    const result = await defectService.linkDefectToCase(ORG_ID, USER_ID, DEFECT_ID, CASE_ID);

    expect(casesBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ defect_id: DEFECT_ID }));
    expect(result.case).toEqual(updatedCase);
  });

  it('throws a 404 AppError when the defect does not exist', async () => {
    mockTables({ defects: () => queryBuilder(undefined) });

    await expect(defectService.linkDefectToCase(ORG_ID, USER_ID, 'missing', CASE_ID)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('throws a 404 AppError when the case does not exist in the organization', async () => {
    mockTables({ defects: () => queryBuilder(BASE_DEFECT), maintenance_cases: () => queryBuilder(undefined) });

    await expect(defectService.linkDefectToCase(ORG_ID, USER_ID, DEFECT_ID, 'missing-case')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
