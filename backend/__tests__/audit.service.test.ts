jest.mock('../src/config/database');

import db from '../src/config/database';
import * as auditService from '../src/services/audit.service';

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const USER_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

const BASE_ENTRY = {
  id: 'audit-1',
  organization_id: ORG_ID,
  user_id: USER_ID,
  entity_type: 'case',
  entity_id: 'case-1',
  action: 'case_updated',
  before_state: { status: 'open' },
  after_state: { status: 'assigned' },
  created_at: new Date('2026-01-15T00:00:00Z'),
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = ['where', 'andWhere', 'whereIn', 'whereRaw', 'orderBy', 'limit', 'offset', 'select', 'whereILike', 'orWhereILike'];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.count = jest.fn(() => builder);
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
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
  mockDb.mockReset();
});

describe('getAuditLog', () => {
  it('applies entity_type, date range, and user filters', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await auditService.getAuditLog(ORG_ID, { entityType: 'case', userId: USER_ID, dateFrom: '2026-01-01', dateTo: '2026-01-31' });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ entity_type: 'case' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ user_id: USER_ID });
    expect(countBuilder.andWhere).toHaveBeenCalledWith('created_at', '>=', '2026-01-01');
    expect(countBuilder.andWhere).toHaveBeenCalledWith('created_at', '<=', '2026-01-31');
  });

  it('treats a non-UUID user filter as a name search instead of an exact user_id match', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    const nameSearchBuilder = queryBuilder([]);
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => nameSearchBuilder)
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => queryBuilder([]));

    await auditService.getAuditLog(ORG_ID, { userId: 'Sarah Chen' });

    expect(countBuilder.andWhere).not.toHaveBeenCalledWith({ user_id: 'Sarah Chen' });
    expect(countBuilder.whereIn).toHaveBeenCalledWith('user_id', expect.anything());
    expect(nameSearchBuilder.whereRaw).toHaveBeenCalledWith("first_name || ' ' || last_name ILIKE ?", ['%Sarah Chen%']);
  });

  it('still does an exact user_id match when the filter value is a UUID', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await auditService.getAuditLog(ORG_ID, { userId: USER_ID });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ user_id: USER_ID });
    expect(countBuilder.whereIn).not.toHaveBeenCalled();
  });

  it('joins user names/emails for each row', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([BASE_ENTRY]);
    const usersBuilder = queryBuilder([{ id: USER_ID, first_name: 'Sarah', last_name: 'Chen', email: 'sarah@acmefleet.test' }]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder).mockImplementationOnce(() => usersBuilder);

    const result = await auditService.getAuditLog(ORG_ID, {});

    expect(result.data[0].created_by_name).toBe('Sarah Chen');
    expect(result.data[0].created_by_email).toBe('sarah@acmefleet.test');
  });

  it('applies a search filter as an andWhere callback', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await auditService.getAuditLog(ORG_ID, { search: 'case_updated' });

    expect(countBuilder.andWhere).toHaveBeenCalledWith(expect.any(Function));
  });

  it('scopes results to the requesting organization (multi-tenant isolation)', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await auditService.getAuditLog(OTHER_ORG_ID, {});

    expect(countBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
    expect(dataBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
  });
});

describe('getAuditLogForEntity', () => {
  it('returns all entries for one entity, sorted DESC, without pagination', async () => {
    const entriesBuilder = queryBuilder([BASE_ENTRY]);
    mockTables({ audit_log: () => entriesBuilder, users: () => queryBuilder([]) });

    const result = await auditService.getAuditLogForEntity(ORG_ID, 'case', 'case-1');

    expect(entriesBuilder.where).toHaveBeenCalledWith({ organization_id: ORG_ID, entity_type: 'case', entity_id: 'case-1' });
    expect(entriesBuilder.orderBy).toHaveBeenCalledWith('created_at', 'desc');
    expect(entriesBuilder.limit).not.toHaveBeenCalled();
    expect(result).toHaveLength(1);
  });
});

describe('getAuditLogExportQuery / csvEscape', () => {
  it('builds a query scoped to org and optional entity_type without pagination', () => {
    const builder = queryBuilder([BASE_ENTRY]);
    mockTables({ audit_log: () => builder });

    auditService.getAuditLogExportQuery(ORG_ID, { entityType: 'case', dateFrom: '2026-01-01', dateTo: '2026-01-31' });

    expect(builder.where).toHaveBeenCalledWith({ organization_id: ORG_ID });
    expect(builder.andWhere).toHaveBeenCalledWith({ entity_type: 'case' });
  });

  it('escapes values containing commas, quotes, or newlines', () => {
    expect(auditService.csvEscape('plain')).toBe('plain');
    expect(auditService.csvEscape('has,comma')).toBe('"has,comma"');
    expect(auditService.csvEscape('has "quotes"')).toBe('"has ""quotes"""');
    expect(auditService.csvEscape('line1\nline2')).toBe('"line1\nline2"');
    expect(auditService.csvEscape(null)).toBe('');
    expect(auditService.csvEscape({ status: 'open' })).toBe('"{""status"":""open""}"');
  });
});
