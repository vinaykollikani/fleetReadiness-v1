jest.mock('../src/config/database');
jest.mock('../src/config/s3');

import db from '../src/config/database';
import { uploadPhoto, resolvePhotoUrls } from '../src/config/s3';
import * as workOrderService from '../src/services/workOrder.service';
import * as maintenanceService from '../src/services/maintenance.service';
import { WorkOrderStatus } from '../src/types/workOrder';

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const USER_ID = 'user-1';
const TECH_ID = 'tech-1';
const CASE_ID = 'case-1';
const ASSET_ID = 'asset-1';
const WORK_ORDER_ID = 'wo-1';

const BASE_CASE = { id: CASE_ID, organization_id: ORG_ID, asset_id: ASSET_ID, status: 'in_progress' };

const BASE_WORK_ORDER = {
  id: WORK_ORDER_ID,
  organization_id: ORG_ID,
  work_order_number: 'WO-2026-000001',
  maintenance_case_id: CASE_ID,
  asset_id: ASSET_ID,
  technician_id: null,
  status: 'assigned' as WorkOrderStatus,
  title: 'Replace propeller',
  description: null,
  priority: 'high',
  estimated_duration_minutes: null,
  actual_duration_minutes: null,
  estimated_hours: null,
  actual_hours: null,
  parts_used: [],
  notes: null,
  photo_urls: [],
  acknowledged_at: null,
  started_at: null,
  completed_at: null,
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = [
    'where',
    'andWhere',
    'whereNull',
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
const mockUploadPhoto = uploadPhoto as jest.Mock;
const mockResolvePhotoUrls = resolvePhotoUrls as jest.Mock;

// The service stores S3 keys and presigns them on the way out. Stand in for that
// here so assertions can tell a stored key apart from the URL a client receives.
function presignedFor(keys: unknown): string[] {
  return (Array.isArray(keys) ? keys : []).map((key) => `https://signed.test/${key}?sig=abc`);
}

function mockTables(map: Record<string, () => unknown>) {
  mockDb.mockImplementation((table: string) => {
    const builder = map[table];
    if (!builder) throw new Error(`Unexpected table in test: ${table}`);
    return builder();
  });
}

beforeEach(() => {
  mockResolvePhotoUrls.mockImplementation((keys: unknown) => Promise.resolve(presignedFor(keys)));
});

afterEach(() => {
  jest.clearAllMocks();
  mockDb.mockReset();
  mockDb.raw = jest.fn((sql: string) => sql);
  mockUploadPhoto.mockReset();
  mockResolvePhotoUrls.mockReset();
});

describe('createWorkOrder', () => {
  it('rejects when the case does not belong to the organization', async () => {
    mockTables({ maintenance_cases: () => queryBuilder(undefined) });

    await expect(
      workOrderService.createWorkOrder(ORG_ID, USER_ID, { case_id: CASE_ID, title: 'Replace propeller', priority: 'high' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('inherits asset_id from the linked case and generates a work order number', async () => {
    const created = { ...BASE_WORK_ORDER };
    const workOrdersBuilder = queryBuilder({ count: '0' });
    workOrdersBuilder.returning = jest.fn(() => Promise.resolve([created]));
    mockTables({
      maintenance_cases: () => queryBuilder(BASE_CASE),
      work_orders: () => workOrdersBuilder,
      audit_log: () => queryBuilder([]),
    });

    const result = await workOrderService.createWorkOrder(ORG_ID, USER_ID, { case_id: CASE_ID, title: 'Replace propeller', priority: 'high' });

    expect(workOrdersBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ asset_id: ASSET_ID, maintenance_case_id: CASE_ID, status: 'assigned', work_order_number: 'WO-2026-000001' })
    );
    expect(result.status).toBe('assigned');
  });

  it('notifies the assigned technician when assigned_to is provided at creation', async () => {
    const created = { ...BASE_WORK_ORDER, technician_id: TECH_ID };
    const workOrdersBuilder = queryBuilder({ count: '0' });
    workOrdersBuilder.returning = jest.fn(() => Promise.resolve([created]));
    const notificationsBuilder = queryBuilder([{ id: 'notif-1' }]);
    mockTables({
      maintenance_cases: () => queryBuilder(BASE_CASE),
      technicians: () => queryBuilder({ id: TECH_ID, organization_id: ORG_ID, user_id: 'tech-user-1' }),
      work_orders: () => workOrdersBuilder,
      audit_log: () => queryBuilder([]),
      assets: () => queryBuilder({ name: 'Phantom 4' }),
      users: () => queryBuilder({ email: 'tech@acmefleet.test' }),
      notifications: () => notificationsBuilder,
    });

    await workOrderService.createWorkOrder(ORG_ID, USER_ID, { case_id: CASE_ID, title: 'Replace propeller', priority: 'high', assigned_to: TECH_ID });

    expect(notificationsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'tech-user-1', type: 'work_order_assigned' })
    );
  });

  it('rejects when assigned_to does not reference a technician in the organization', async () => {
    mockTables({ maintenance_cases: () => queryBuilder(BASE_CASE), technicians: () => queryBuilder(undefined) });

    await expect(
      workOrderService.createWorkOrder(ORG_ID, USER_ID, { case_id: CASE_ID, title: 'Replace propeller', priority: 'high', assigned_to: TECH_ID })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('retries work order number generation on a unique-constraint collision', async () => {
    const created = { ...BASE_WORK_ORDER, work_order_number: 'WO-2026-000002' };
    const workOrdersBuilder = queryBuilder({ count: '0' });
    const uniqueViolation = Object.assign(new Error('duplicate key'), { code: '23505' });
    workOrdersBuilder.returning = jest.fn().mockRejectedValueOnce(uniqueViolation).mockResolvedValueOnce([created]);
    mockTables({
      maintenance_cases: () => queryBuilder(BASE_CASE),
      work_orders: () => workOrdersBuilder,
      audit_log: () => queryBuilder([]),
    });

    const result = await workOrderService.createWorkOrder(ORG_ID, USER_ID, { case_id: CASE_ID, title: 'Replace propeller', priority: 'high' });

    expect(workOrdersBuilder.returning).toHaveBeenCalledTimes(2);
    expect(result.work_order_number).toBe('WO-2026-000002');
  });
});

describe('updateWorkOrder transitions', () => {
  const VALID_TRANSITIONS: Array<[WorkOrderStatus, WorkOrderStatus]> = [
    ['assigned', 'acknowledged'],
    ['acknowledged', 'in_progress'],
    ['in_progress', 'paused'],
    ['in_progress', 'completed'],
    ['paused', 'in_progress'],
  ];

  it.each(VALID_TRANSITIONS)('allows %s -> %s', async (from, to) => {
    const existing = { ...BASE_WORK_ORDER, status: from, started_at: from === 'assigned' || from === 'acknowledged' ? null : new Date() };
    const updated = { ...existing, status: to };
    const workOrdersBuilder = queryBuilder(existing);
    workOrdersBuilder.returning = jest.fn(() => Promise.resolve([updated]));
    const casesBuilder = queryBuilder(BASE_CASE);
    casesBuilder.returning = jest.fn().mockResolvedValue([{ ...BASE_CASE, status: 'inspection' }]);
    mockTables({
      work_orders: () => workOrdersBuilder,
      audit_log: () => queryBuilder([]),
      maintenance_cases: () => casesBuilder,
      assets: () => queryBuilder({ name: 'Phantom 4' }),
      users: () => queryBuilder({ email: 'sarah@acmefleet.test' }),
      notifications: () => queryBuilder([{ id: 'notif-1' }]),
    });

    const result = await workOrderService.updateWorkOrder(ORG_ID, USER_ID, WORK_ORDER_ID, { status: to });

    expect(result.status).toBe(to);
  });

  const INVALID_TRANSITIONS: Array<[WorkOrderStatus, WorkOrderStatus]> = [
    ['assigned', 'in_progress'],
    ['assigned', 'completed'],
    ['acknowledged', 'completed'],
    ['completed', 'in_progress'],
    ['paused', 'completed'],
  ];

  it.each(INVALID_TRANSITIONS)('rejects %s -> %s with 409', async (from, to) => {
    mockTables({ work_orders: () => queryBuilder({ ...BASE_WORK_ORDER, status: from }) });

    await expect(workOrderService.updateWorkOrder(ORG_ID, USER_ID, WORK_ORDER_ID, { status: to })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('sets started_at on first transition to in_progress', async () => {
    const existing = { ...BASE_WORK_ORDER, status: 'acknowledged', started_at: null };
    const workOrdersBuilder = queryBuilder(existing);
    workOrdersBuilder.returning = jest.fn(() => Promise.resolve([{ ...existing, status: 'in_progress', started_at: new Date() }]));
    mockTables({ work_orders: () => workOrdersBuilder, audit_log: () => queryBuilder([]) });

    await workOrderService.updateWorkOrder(ORG_ID, USER_ID, WORK_ORDER_ID, { status: 'in_progress' });

    expect(workOrdersBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ started_at: expect.any(Date) }));
  });

  it('on completion, calculates actual_hours/minutes, auto-advances the parent case, and notifies the case creator', async () => {
    const startedAt = new Date(Date.now() - 2 * 3600 * 1000);
    const existing = { ...BASE_WORK_ORDER, status: 'in_progress', started_at: startedAt };
    const completed = { ...existing, status: 'completed', completed_at: new Date(), actual_hours: 2 };
    const workOrdersBuilder = queryBuilder(existing);
    workOrdersBuilder.returning = jest.fn(() => Promise.resolve([completed]));
    const casesBuilder = queryBuilder({ ...BASE_CASE, created_by: 'creator-user-1' });
    casesBuilder.returning = jest.fn().mockResolvedValue([{ ...BASE_CASE, status: 'inspection' }]);
    const notificationsBuilder = queryBuilder([{ id: 'notif-1' }]);
    mockTables({
      work_orders: () => workOrdersBuilder,
      audit_log: () => queryBuilder([]),
      maintenance_cases: () => casesBuilder,
      assets: () => queryBuilder({ name: 'Phantom 4' }),
      users: () => queryBuilder({ email: 'creator@acmefleet.test' }),
      notifications: () => notificationsBuilder,
    });

    await workOrderService.updateWorkOrder(ORG_ID, USER_ID, WORK_ORDER_ID, { status: 'completed' });

    expect(workOrdersBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ completed_at: expect.any(Date), actual_hours: expect.any(Number), actual_duration_minutes: expect.any(Number) })
    );
    expect(casesBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'inspection' }));
    expect(notificationsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'creator-user-1', type: 'inspection_result' })
    );
  });

  it('throws a 404 when the work order does not exist in the organization', async () => {
    mockTables({ work_orders: () => queryBuilder(undefined) });

    await expect(workOrderService.updateWorkOrder(OTHER_ORG_ID, USER_ID, 'missing', { status: 'acknowledged' })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('forceCaseToInspection (used by the completion cascade)', () => {
  it('writes an audit_log entry for the case update', async () => {
    const casesBuilder = queryBuilder(BASE_CASE);
    casesBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_CASE, status: 'inspection' }]));
    const auditBuilder = queryBuilder([]);
    mockTables({ maintenance_cases: () => casesBuilder, audit_log: () => auditBuilder });

    await maintenanceService.forceCaseToInspection(ORG_ID, USER_ID, CASE_ID);

    expect(auditBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ entity_type: 'case', action: 'case_updated' }));
  });
});

describe('getWorkOrders my_orders filter', () => {
  it('resolves the requesting user to their technician id and scopes results to it', async () => {
    const technicianBuilder = queryBuilder({ id: TECH_ID, organization_id: ORG_ID, user_id: USER_ID });
    const countBuilder = queryBuilder({ count: '1' });
    // Empty rows keeps this test focused on the technician-resolution + filter behavior
    // without needing to also mock the subsequent assignee/asset/case batch-join queries.
    const dataBuilder = queryBuilder([]);
    mockDb
      .mockImplementationOnce(() => technicianBuilder)
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => dataBuilder);

    await workOrderService.getWorkOrders(ORG_ID, { myOrders: true, requestingUserId: USER_ID });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ technician_id: TECH_ID });
  });

  it('returns an empty page when the requesting user has no technician profile', async () => {
    mockTables({ technicians: () => queryBuilder(undefined) });

    const result = await workOrderService.getWorkOrders(ORG_ID, { myOrders: true, requestingUserId: USER_ID });

    expect(result).toEqual({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  });
});

describe('getWorkOrderById', () => {
  it('returns the work order with joined case, asset, assignee, and audit trail', async () => {
    const withAssignee = { ...BASE_WORK_ORDER, technician_id: TECH_ID };
    const caseRow = { id: CASE_ID, case_number: 'MAINT-2026-000001', status: 'in_progress', sla_due_at: new Date() };
    const asset = { id: ASSET_ID, code: 'DRONE-001', name: 'Phantom 4', asset_type: 'drone', manufacturer: 'DJI' };
    const assignee = { id: TECH_ID, first_name: 'Alex', last_name: 'Kim', email: 'alex@acmefleet.test' };
    mockTables({
      work_orders: () => queryBuilder(withAssignee),
      maintenance_cases: () => queryBuilder(caseRow),
      assets: () => queryBuilder(asset),
      technicians: () => queryBuilder(assignee),
      audit_log: () => queryBuilder([]),
    });

    const result = await workOrderService.getWorkOrderById(ORG_ID, WORK_ORDER_ID);

    expect(result.case).toEqual(caseRow);
    expect(result.asset).toEqual(asset);
    expect(result.assignee).toEqual(assignee);
    expect(result.auditTrail).toEqual([]);
  });
});

describe('multi-tenant isolation', () => {
  it('scopes getWorkOrderById to the organization and 404s across tenants', async () => {
    mockTables({ work_orders: () => queryBuilder(undefined) });

    await expect(workOrderService.getWorkOrderById(OTHER_ORG_ID, WORK_ORDER_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('scopes getWorkOrders list queries to the requesting organization', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await workOrderService.getWorkOrders(OTHER_ORG_ID, {});

    expect(countBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
    expect(dataBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
  });
});

describe('getWorkOrders joins', () => {
  it('attaches assignee, asset, and case summaries to each row', async () => {
    const rowWithJoins = { ...BASE_WORK_ORDER, technician_id: TECH_ID };
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([rowWithJoins]);
    const technician = { id: TECH_ID, first_name: 'Alex', last_name: 'Kim' };
    const asset = { id: ASSET_ID, code: 'DRONE-001', name: 'Phantom 4' };
    const caseRow = { id: CASE_ID, case_number: 'MAINT-2026-000001' };
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => queryBuilder([technician]))
      .mockImplementationOnce(() => queryBuilder([asset]))
      .mockImplementationOnce(() => queryBuilder([caseRow]));

    const result = await workOrderService.getWorkOrders(ORG_ID, {});

    expect(result.data[0].assignee).toEqual(technician);
    expect(result.data[0].asset).toEqual(asset);
    expect(result.data[0].case).toEqual(caseRow);
  });
});

describe('addWorkOrderPhotos', () => {
  it('appends newly uploaded photo keys without overwriting existing ones, returning presigned URLs', async () => {
    // uploadPhoto returns an S3 key, not a URL — the bucket is private.
    const existing = { ...BASE_WORK_ORDER, photo_urls: ['work-orders/org-1/existing.jpg'] };
    mockUploadPhoto.mockResolvedValueOnce('work-orders/org-1/new.jpg');
    const workOrdersBuilder = queryBuilder(existing);
    const merged = [...existing.photo_urls, 'work-orders/org-1/new.jpg'];
    workOrdersBuilder.returning = jest.fn(() => Promise.resolve([{ ...existing, photo_urls: merged }]));
    mockTables({ work_orders: () => workOrdersBuilder, audit_log: () => queryBuilder([]) });

    const result = await workOrderService.addWorkOrderPhotos(ORG_ID, USER_ID, WORK_ORDER_ID, [
      { buffer: Buffer.from('a'), originalname: 'new.jpg', mimetype: 'image/jpeg', size: 1 },
    ]);

    // Keys are what get persisted…
    expect(workOrdersBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ photo_urls: JSON.stringify(merged) })
    );
    // …and presigned URLs are what the caller receives.
    expect(mockResolvePhotoUrls).toHaveBeenCalledWith(merged);
    expect(result).toEqual(presignedFor(merged));
  });

  it('maps an S3 upload failure to a 502 AppError', async () => {
    mockUploadPhoto.mockRejectedValue(new Error('network error'));
    mockTables({ work_orders: () => queryBuilder(BASE_WORK_ORDER) });

    await expect(
      workOrderService.addWorkOrderPhotos(ORG_ID, USER_ID, WORK_ORDER_ID, [
        { buffer: Buffer.from('a'), originalname: 'new.jpg', mimetype: 'image/jpeg', size: 1 },
      ])
    ).rejects.toMatchObject({ statusCode: 502 });
  });

  it('throws 404 when the work order does not exist in the organization', async () => {
    mockTables({ work_orders: () => queryBuilder(undefined) });

    await expect(
      workOrderService.addWorkOrderPhotos(ORG_ID, USER_ID, 'missing', [])
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('getWorkOrderStats', () => {
  it('returns totals, status breakdown, and my_open_orders scoped to the requester', async () => {
    const technicianBuilder = queryBuilder({ id: TECH_ID, organization_id: ORG_ID, user_id: USER_ID });
    const totalBuilder = queryBuilder({ count: '5' });
    const statusBuilder = queryBuilder([{ status: 'assigned', count: '2' }]);
    const avgBuilder = queryBuilder({ avgHours: '3.5' });
    const completedThisWeekBuilder = queryBuilder({ count: '1' });
    const myOpenOrdersBuilder = queryBuilder({ count: '4' });

    mockDb
      .mockImplementationOnce(() => technicianBuilder)
      .mockImplementationOnce(() => totalBuilder)
      .mockImplementationOnce(() => statusBuilder)
      .mockImplementationOnce(() => avgBuilder)
      .mockImplementationOnce(() => completedThisWeekBuilder)
      .mockImplementationOnce(() => myOpenOrdersBuilder);

    const stats = await workOrderService.getWorkOrderStats(ORG_ID, USER_ID);

    expect(stats.total).toBe(5);
    expect(stats.by_status.assigned).toBe(2);
    expect(stats.by_status.completed).toBe(0);
    expect(stats.avg_completion_hours).toBe(3.5);
    expect(stats.completed_this_week).toBe(1);
    expect(stats.my_open_orders).toBe(4);
  });
});
