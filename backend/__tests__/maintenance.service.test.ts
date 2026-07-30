jest.mock('../src/config/database');

import db from '../src/config/database';
import * as maintenanceService from '../src/services/maintenance.service';
import { CaseStatus } from '../src/types/maintenance';

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const USER_ID = 'user-1';
const CASE_ID = 'case-1';
const ASSET_ID = 'asset-1';
const TECH_ID = 'tech-1';
const DEFECT_ID = 'defect-1';

const BASE_ASSET = { id: ASSET_ID, organization_id: ORG_ID, code: 'DRONE-001', deleted_at: null };

const BASE_CASE = {
  id: CASE_ID,
  organization_id: ORG_ID,
  defect_id: null,
  asset_id: ASSET_ID,
  case_number: 'MAINT-2026-000001',
  title: 'Repair drone',
  description: null,
  status: 'open' as CaseStatus,
  priority: 'high',
  required_skills: null,
  assigned_technician_id: null,
  created_by: USER_ID,
  sla_due_at: new Date(Date.now() + 24 * 3600 * 1000),
  notes: null,
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = [
    'where',
    'andWhere',
    'whereNull',
    'whereNotNull',
    'whereIn',
    'whereNotIn',
    'whereRaw',
    'orderBy',
    'orderByRaw',
    'limit',
    'offset',
    'select',
    'groupBy',
    'join',
  ];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.count = jest.fn(() => builder);
  builder.avg = jest.fn(() => builder);
  builder.insert = jest.fn(() => builder);
  builder.update = jest.fn(() => builder);
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
  builder.returning = jest.fn(() => Promise.resolve(result));
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const mockDb = db as unknown as jest.Mock & { raw: jest.Mock };
mockDb.raw = jest.fn((sql: string) => sql);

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
  mockDb.raw = jest.fn((sql: string) => sql);
});

describe('getSlaStatus', () => {
  const NOW = new Date('2026-01-01T00:00:00Z');

  it('is green ("On Track") when more than 48 hours remain', () => {
    const due = new Date(NOW.getTime() + 49 * 3600 * 1000);
    expect(maintenanceService.getSlaStatus(due, NOW)).toMatchObject({ status: 'green', label: 'On Track' });
  });

  it('is yellow ("Due Soon") between 2 and 48 hours remaining', () => {
    const due = new Date(NOW.getTime() + 10 * 3600 * 1000);
    expect(maintenanceService.getSlaStatus(due, NOW)).toMatchObject({ status: 'yellow', label: 'Due Soon' });
  });

  it('is red ("Overdue Soon") between 0 and 2 hours remaining', () => {
    const due = new Date(NOW.getTime() + 1 * 3600 * 1000);
    expect(maintenanceService.getSlaStatus(due, NOW)).toMatchObject({ status: 'red', label: 'Overdue Soon' });
  });

  it('is red ("Overdue") once the deadline has passed', () => {
    const due = new Date(NOW.getTime() - 3600 * 1000);
    expect(maintenanceService.getSlaStatus(due, NOW)).toMatchObject({ status: 'red', label: 'Overdue' });
  });
});

describe('calculateSlaDueAt', () => {
  const FROM = new Date('2026-01-01T00:00:00Z');

  it.each([
    ['critical', 4],
    ['high', 24],
    ['medium', 72],
    ['low', 24 * 7],
  ])('adds %s hours for %s priority', (priority, hours) => {
    const due = maintenanceService.calculateSlaDueAt(priority, FROM);
    expect(due.getTime() - FROM.getTime()).toBe((hours as number) * 3600 * 1000);
  });
});

describe('createCase', () => {
  it('rejects when the asset does not belong to the organization', async () => {
    mockTables({ assets: () => queryBuilder(undefined) });

    await expect(
      maintenanceService.createCase(ORG_ID, USER_ID, { asset_id: ASSET_ID, title: 'Repair drone', priority: 'high' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('rejects when the defect does not belong to the organization', async () => {
    mockTables({ assets: () => queryBuilder(BASE_ASSET), defects: () => queryBuilder(undefined) });

    await expect(
      maintenanceService.createCase(ORG_ID, USER_ID, { asset_id: ASSET_ID, title: 'Repair drone', priority: 'high', defect_id: DEFECT_ID })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('creates an open case with a generated case number and derived SLA deadline', async () => {
    const created = { ...BASE_CASE };
    const casesBuilder = queryBuilder({ count: '0' });
    casesBuilder.returning = jest.fn(() => Promise.resolve([created]));
    mockTables({
      assets: () => queryBuilder(BASE_ASSET),
      maintenance_cases: () => casesBuilder,
      audit_log: () => queryBuilder([]),
    });

    const result = await maintenanceService.createCase(ORG_ID, USER_ID, { asset_id: ASSET_ID, title: 'Repair drone', priority: 'high' });

    expect(casesBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'open', case_number: 'MAINT-2026-000001', organization_id: ORG_ID, created_by: USER_ID })
    );
    expect(result.status).toBe('open');
    expect(result.sla_status.status).toBeDefined();
  });

  it('retries case number generation on a unique-constraint collision', async () => {
    const created = { ...BASE_CASE, case_number: 'MAINT-2026-000002' };
    const casesBuilder = queryBuilder({ count: '0' });
    const uniqueViolation = Object.assign(new Error('duplicate key'), { code: '23505' });
    casesBuilder.returning = jest
      .fn()
      .mockRejectedValueOnce(uniqueViolation)
      .mockResolvedValueOnce([created]);
    mockTables({
      assets: () => queryBuilder(BASE_ASSET),
      maintenance_cases: () => casesBuilder,
      audit_log: () => queryBuilder([]),
    });

    const result = await maintenanceService.createCase(ORG_ID, USER_ID, { asset_id: ASSET_ID, title: 'Repair drone', priority: 'high' });

    expect(casesBuilder.returning).toHaveBeenCalledTimes(2);
    expect(result.case_number).toBe('MAINT-2026-000002');
  });
});

describe('updateCase transitions', () => {
  const VALID_TRANSITIONS: Array<[CaseStatus, CaseStatus]> = [
    ['open', 'assigned'],
    ['open', 'on_hold'],
    ['open', 'cancelled'],
    ['assigned', 'in_progress'],
    ['assigned', 'on_hold'],
    ['assigned', 'cancelled'],
    ['on_hold', 'open'],
    ['on_hold', 'assigned'],
    ['in_progress', 'inspection'],
    ['in_progress', 'on_hold'],
    ['in_progress', 'cancelled'],
    ['inspection', 'completed'],
    ['inspection', 'open'],
  ];

  it.each(VALID_TRANSITIONS)('allows %s -> %s', async (from, to) => {
    const existing = { ...BASE_CASE, status: from, assigned_technician_id: to === 'assigned' ? TECH_ID : null };
    const updated = { ...existing, status: to };
    const casesBuilder = queryBuilder(existing);
    casesBuilder.returning = jest.fn(() => Promise.resolve([updated]));
    mockTables({
      maintenance_cases: () => casesBuilder,
      technicians: () => queryBuilder({ id: TECH_ID, organization_id: ORG_ID, user_id: USER_ID }),
      audit_log: () => queryBuilder([]),
      assets: () => queryBuilder({ name: 'Phantom 4' }),
      users: () => queryBuilder({ email: 'alex@acmefleet.test' }),
      notifications: () => queryBuilder([{ id: 'notif-1' }]),
    });

    const input = to === 'assigned' && from !== 'on_hold' ? { status: to, assigned_to: TECH_ID } : { status: to };
    const result = await maintenanceService.updateCase(ORG_ID, USER_ID, CASE_ID, input as never);

    expect(result.status).toBe(to);
  });

  const INVALID_TRANSITIONS: Array<[CaseStatus, CaseStatus]> = [
    ['open', 'in_progress'],
    ['open', 'inspection'],
    ['open', 'completed'],
    ['assigned', 'inspection'],
    ['assigned', 'completed'],
    ['completed', 'open'],
    ['cancelled', 'open'],
    ['inspection', 'in_progress'],
  ];

  it.each(INVALID_TRANSITIONS)('rejects %s -> %s with 409', async (from, to) => {
    mockTables({ maintenance_cases: () => queryBuilder({ ...BASE_CASE, status: from }) });

    await expect(maintenanceService.updateCase(ORG_ID, USER_ID, CASE_ID, { status: to })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('rejects transitioning to "assigned" without an assignee', async () => {
    mockTables({ maintenance_cases: () => queryBuilder({ ...BASE_CASE, status: 'open', assigned_technician_id: null }) });

    await expect(maintenanceService.updateCase(ORG_ID, USER_ID, CASE_ID, { status: 'assigned' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('throws a 404 when the case does not exist in the organization', async () => {
    mockTables({ maintenance_cases: () => queryBuilder(undefined) });

    await expect(maintenanceService.updateCase(ORG_ID, USER_ID, 'missing', { status: 'on_hold' })).rejects.toMatchObject({ statusCode: 404 });
  });

  it('notifies the assigned technician on open -> assigned', async () => {
    const existing = { ...BASE_CASE, status: 'open', assigned_technician_id: null };
    const updated = { ...existing, status: 'assigned', assigned_technician_id: TECH_ID };
    const casesBuilder = queryBuilder(existing);
    casesBuilder.returning = jest.fn(() => Promise.resolve([updated]));
    const notificationsBuilder = queryBuilder([{ id: 'notif-1' }]);
    mockTables({
      maintenance_cases: () => casesBuilder,
      technicians: () => queryBuilder({ id: TECH_ID, organization_id: ORG_ID, user_id: 'tech-user-1' }),
      audit_log: () => queryBuilder([]),
      assets: () => queryBuilder({ name: 'Phantom 4' }),
      users: () => queryBuilder({ email: 'tech@acmefleet.test' }),
      notifications: () => notificationsBuilder,
    });

    await maintenanceService.updateCase(ORG_ID, USER_ID, CASE_ID, { status: 'assigned', assigned_to: TECH_ID });

    expect(notificationsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'tech-user-1', type: 'case_assigned' })
    );
  });
});

describe('getCases', () => {
  it('applies status, priority, asset, and assignee filters', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await maintenanceService.getCases(ORG_ID, { status: 'open', priority: 'high', assetId: ASSET_ID, assignedTo: TECH_ID });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ status: 'open' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ priority: 'high' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ asset_id: ASSET_ID });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ assigned_technician_id: TECH_ID });
  });

  it('applies an sla_status=overdue filter excluding terminal statuses', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await maintenanceService.getCases(ORG_ID, { slaStatus: 'overdue' });

    expect(countBuilder.whereNotIn).toHaveBeenCalledWith('status', ['completed', 'cancelled', 'archived']);
  });

  it('applies a search filter as an andWhere callback', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await maintenanceService.getCases(ORG_ID, { search: 'drone' });

    expect(countBuilder.andWhere).toHaveBeenCalledWith(expect.any(Function));
  });

  it('defaults to sorting by sla_due_at ascending (overdue first)', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await maintenanceService.getCases(ORG_ID, {});

    expect(dataBuilder.orderBy).toHaveBeenCalledWith('sla_due_at', 'asc');
  });

  it('only ever scopes results to the requesting organization', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await maintenanceService.getCases(OTHER_ORG_ID, {});

    expect(countBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
    expect(dataBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
  });
});

describe('getCaseById (multi-tenant isolation)', () => {
  it('returns 404 when the case belongs to a different organization', async () => {
    // Org B's query is scoped by organization_id in the WHERE clause, so a case
    // owned by org A never matches and .first() resolves undefined.
    mockTables({ maintenance_cases: () => queryBuilder(undefined) });

    await expect(maintenanceService.getCaseById(OTHER_ORG_ID, CASE_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('returns the case with joined asset, assignee, and audit trail', async () => {
    const asset = { id: ASSET_ID, code: 'DRONE-001', name: 'Phantom 4', asset_type: 'drone', status: 'active' };
    const withAssignee = { ...BASE_CASE, assigned_technician_id: TECH_ID, defect_id: null, created_by: null };
    mockTables({
      maintenance_cases: () => queryBuilder(withAssignee),
      assets: () => queryBuilder(asset),
      technicians: () => queryBuilder({ id: TECH_ID, first_name: 'Alex', last_name: 'Kim', email: 'alex@acmefleet.test' }),
      work_orders: () => queryBuilder([]),
      audit_log: () => queryBuilder([]),
    });

    const result = await maintenanceService.getCaseById(ORG_ID, CASE_ID);

    expect(result.asset).toEqual(asset);
    expect(result.assignee).toMatchObject({ id: TECH_ID });
    expect(result.workOrders).toEqual([]);
  });
});

describe('getCaseStats', () => {
  it('returns totals, status/priority breakdowns, and overdue/due_soon counts', async () => {
    const totalBuilder = queryBuilder({ count: '9' });
    const statusBuilder = queryBuilder([
      { status: 'open', count: '3' },
      { status: 'completed', count: '2' },
    ]);
    const priorityBuilder = queryBuilder([{ priority: 'critical', count: '1' }]);
    const overdueBuilder = queryBuilder({ count: '2' });
    const dueSoonBuilder = queryBuilder({ count: '1' });
    const avgBuilder = queryBuilder({ avgHours: '12.5' });

    mockDb
      .mockImplementationOnce(() => totalBuilder)
      .mockImplementationOnce(() => statusBuilder)
      .mockImplementationOnce(() => priorityBuilder)
      .mockImplementationOnce(() => overdueBuilder)
      .mockImplementationOnce(() => dueSoonBuilder)
      .mockImplementationOnce(() => avgBuilder);

    const stats = await maintenanceService.getCaseStats(ORG_ID);

    expect(stats.total).toBe(9);
    expect(stats.by_status.open).toBe(3);
    expect(stats.by_status.completed).toBe(2);
    expect(stats.by_status.cancelled).toBe(0);
    expect(stats.by_priority.critical).toBe(1);
    expect(stats.by_priority.low).toBe(0);
    expect(stats.overdue).toBe(2);
    expect(stats.due_soon).toBe(1);
    expect(stats.avg_resolution_hours).toBe(12.5);
  });
});
