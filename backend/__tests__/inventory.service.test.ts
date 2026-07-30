jest.mock('../src/config/database');

import db from '../src/config/database';
import * as inventoryService from '../src/services/inventory.service';

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const ACTOR_ID = 'actor-1';
const PART_ID = 'part-1';
const LOCATION_ID = 'loc-1';
const WORK_ORDER_ID = 'wo-1';
const INVENTORY_ID = 'inv-1';

const BASE_PART = {
  id: PART_ID,
  organization_id: ORG_ID,
  preferred_supplier_id: null,
  sku: 'PART-001',
  part_number: 'PART-001',
  name: 'Propeller blade',
  category: 'propeller',
  manufacturer: 'DJI',
  unit_cost: '25.00',
};

const BASE_INVENTORY = {
  id: INVENTORY_ID,
  organization_id: ORG_ID,
  part_id: PART_ID,
  location_id: LOCATION_ID,
  quantity_available: 10,
  quantity_reserved: 2,
  quantity_damaged: 0,
  quantity_obsolete: 0,
  reorder_threshold: 5,
  reorder_quantity: 20,
  lead_time_days: 7,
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
    'whereILike',
    'orWhereILike',
    'orderBy',
    'orderByRaw',
    'limit',
    'offset',
    'select',
    'groupBy',
    'join',
    'forUpdate',
    'clone',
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

const mockDb = db as unknown as jest.Mock & { raw: jest.Mock; transaction: jest.Mock };
// The service treats `trx` exactly like `db` (both are `table => builder` callables),
// so routing a transaction through the same mocked table map is a faithful stand-in.
mockDb.raw = jest.fn((sql: string) => sql);
mockDb.transaction = jest.fn((callback: (trx: unknown) => unknown) => callback(mockDb));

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
  mockDb.transaction = jest.fn((callback: (trx: unknown) => unknown) => callback(mockDb));
});

describe('createPart', () => {
  it('rejects a duplicate part_number within the organization', async () => {
    mockTables({ parts: () => queryBuilder(BASE_PART) });

    await expect(
      inventoryService.createPart(ORG_ID, ACTOR_ID, { part_number: 'PART-001', name: 'Propeller blade', category: 'propeller', unit_cost: 25 })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('creates a part without an inventory row when no location_id is given', async () => {
    const partsBuilder = queryBuilder(undefined);
    partsBuilder.returning = jest.fn(() => Promise.resolve([BASE_PART]));
    mockTables({ parts: () => partsBuilder, audit_log: () => queryBuilder([]) });

    const result = await inventoryService.createPart(ORG_ID, ACTOR_ID, {
      part_number: 'PART-001',
      name: 'Propeller blade',
      category: 'propeller',
      unit_cost: 25,
    });

    expect(result.inventory).toBeNull();
  });

  it('creates an inventory row (all quantities zero) when location_id is given', async () => {
    const partsBuilder = queryBuilder(undefined);
    partsBuilder.returning = jest.fn(() => Promise.resolve([BASE_PART]));
    const inventoryBuilder = queryBuilder(undefined);
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_available: 0, quantity_reserved: 0 }]));
    mockTables({ parts: () => partsBuilder, inventory: () => inventoryBuilder, audit_log: () => queryBuilder([]) });

    const result = await inventoryService.createPart(ORG_ID, ACTOR_ID, {
      part_number: 'PART-001',
      name: 'Propeller blade',
      category: 'propeller',
      unit_cost: 25,
      location_id: LOCATION_ID,
      reorder_threshold: 5,
      reorder_quantity: 20,
    });

    expect(inventoryBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ quantity_available: 0, quantity_reserved: 0, quantity_damaged: 0, quantity_obsolete: 0, reorder_threshold: 5 })
    );
    expect(result.inventory).not.toBeNull();
  });
});

describe('getParts', () => {
  it('derives stock_status: out_of_stock, low_stock, in_stock', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([{ ...BASE_PART, id: 'p1' }, { ...BASE_PART, id: 'p2' }, { ...BASE_PART, id: 'p3' }]);
    const inventoryRows = [
      { part_id: 'p1', quantity_available: 0, quantity_reserved: 0, reorder_threshold: 5 },
      { part_id: 'p2', quantity_available: 3, quantity_reserved: 0, reorder_threshold: 5 },
      { part_id: 'p3', quantity_available: 10, quantity_reserved: 0, reorder_threshold: 5 },
    ];
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => queryBuilder(inventoryRows))
      .mockImplementationOnce(() => queryBuilder([]));

    const result = await inventoryService.getParts(ORG_ID, {});

    expect(result.data.find((p: { id: string }) => p.id === 'p1')?.stock_status).toBe('out_of_stock');
    expect(result.data.find((p: { id: string }) => p.id === 'p2')?.stock_status).toBe('low_stock');
    expect(result.data.find((p: { id: string }) => p.id === 'p3')?.stock_status).toBe('in_stock');
  });

  it('aggregates reorder_threshold, reorder_quantity, and lead_time_days from inventory across locations', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([BASE_PART]);
    const inventoryRows = [
      { part_id: PART_ID, quantity_available: 10, quantity_reserved: 2, reorder_threshold: 5, reorder_quantity: 20, lead_time_days: 7 },
      { part_id: PART_ID, quantity_available: 4, quantity_reserved: 0, reorder_threshold: 3, reorder_quantity: 10, lead_time_days: 3 },
    ];
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => queryBuilder(inventoryRows))
      .mockImplementationOnce(() => queryBuilder([]));

    const result = await inventoryService.getParts(ORG_ID, {});

    expect(result.data[0].reorder_threshold).toBe(8);
    expect(result.data[0].reorder_quantity).toBe(30);
    expect(result.data[0].lead_time_days).toBe(3);
    expect(result.data[0].unit_cost).toBe(BASE_PART.unit_cost);
  });

  it('applies a low_stock filter as an inventory subquery', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    // Each applyPartFilters() call constructs an inventory subquery argument, which
    // itself consumes one db() call even though its result is never awaited directly.
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => queryBuilder([]))
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => queryBuilder([]));

    await inventoryService.getParts(ORG_ID, { lowStock: true });

    expect(countBuilder.whereIn).toHaveBeenCalledWith('id', expect.anything());
  });
});

describe('getPartById', () => {
  it('returns the part with per-location inventory breakdown and recent transactions', async () => {
    const inventoryRows = [{ ...BASE_INVENTORY, location_name: 'Central Warehouse' }];
    const transactions = [{ id: 'txn-1', transaction_type: 'reserve', quantity: 2 }];
    mockDb
      .mockImplementationOnce(() => queryBuilder(BASE_PART))
      .mockImplementationOnce(() => queryBuilder(inventoryRows))
      .mockImplementationOnce(() => queryBuilder(transactions));

    const result = await inventoryService.getPartById(ORG_ID, PART_ID);

    expect(result.inventoryByLocation).toHaveLength(1);
    expect(result.inventoryByLocation[0].stock_status).toBe('in_stock');
    expect(result.recentTransactions).toEqual(transactions);
    expect(result.supplier).toBeNull();
  });

  it('includes org-wide reorder_threshold/reorder_quantity/lead_time_days aggregates', async () => {
    const inventoryRows = [{ ...BASE_INVENTORY, location_name: 'Central Warehouse' }];
    mockDb
      .mockImplementationOnce(() => queryBuilder(BASE_PART))
      .mockImplementationOnce(() => queryBuilder(inventoryRows))
      .mockImplementationOnce(() => queryBuilder([]));

    const result = await inventoryService.getPartById(ORG_ID, PART_ID);

    expect(result.reorder_threshold).toBe(BASE_INVENTORY.reorder_threshold);
    expect(result.reorder_quantity).toBe(BASE_INVENTORY.reorder_quantity);
    expect(result.lead_time_days).toBe(BASE_INVENTORY.lead_time_days);
  });
});

describe('getInventory', () => {
  it('derives stock_status and quantity_to_order per row', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([BASE_INVENTORY]); // available:10, threshold:5, reorder_quantity:20
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => queryBuilder([BASE_PART]));

    const result = await inventoryService.getInventory(ORG_ID, {});

    expect(result.data[0].stock_status).toBe('in_stock');
    expect(result.data[0].quantity_to_order).toBe(0);
    expect(result.data[0].part).toEqual(BASE_PART);
  });

  it('recommends reordering when at or below threshold', async () => {
    const lowInventory = { ...BASE_INVENTORY, quantity_available: 5 }; // == threshold of 5
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([lowInventory]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder).mockImplementationOnce(() => queryBuilder([]));

    const result = await inventoryService.getInventory(ORG_ID, { stockStatus: 'low_stock' });

    expect(result.data[0].quantity_to_order).toBe(20);
  });
});

describe('reservePart', () => {
  it('reserves stock when sufficient quantity is available', async () => {
    const inventoryBuilder = queryBuilder(BASE_INVENTORY);
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_available: 5, quantity_reserved: 7 }]));
    mockTables({ inventory: () => inventoryBuilder, inventory_transactions: () => queryBuilder([]), audit_log: () => queryBuilder([]) });

    const result = await inventoryService.reservePart(ORG_ID, ACTOR_ID, {
      part_id: PART_ID,
      quantity: 5,
      work_order_id: WORK_ORDER_ID,
      location_id: LOCATION_ID,
    });

    expect(inventoryBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ quantity_available: 5, quantity_reserved: 7 })
    );
    expect(result.quantity_available).toBe(5);
  });

  it('rejects with 400 when requested quantity exceeds availability', async () => {
    mockTables({ inventory: () => queryBuilder(BASE_INVENTORY) });

    await expect(
      inventoryService.reservePart(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 999, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('throws 404 when no inventory record exists for the part at that location', async () => {
    mockTables({ inventory: () => queryBuilder(undefined) });

    await expect(
      inventoryService.reservePart(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 1, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('is scoped to the requesting organization (multi-tenant isolation)', async () => {
    const inventoryBuilder = queryBuilder(undefined);
    mockTables({ inventory: () => inventoryBuilder });

    await expect(
      inventoryService.reservePart(OTHER_ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 1, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID })
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(inventoryBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID, part_id: PART_ID, location_id: LOCATION_ID });
  });
});

describe('consumePart', () => {
  it('decrements only quantity_reserved when the reservation fully covers the amount', async () => {
    const inventoryBuilder = queryBuilder(BASE_INVENTORY); // available:10, reserved:2
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_reserved: 0 }]));
    mockTables({ inventory: () => inventoryBuilder, inventory_transactions: () => queryBuilder([]), audit_log: () => queryBuilder([]) });

    await inventoryService.consumePart(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 2, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID });

    expect(inventoryBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ quantity_reserved: 0, quantity_available: 10 })
    );
  });

  it('draws the shortfall from quantity_available when the reservation is insufficient', async () => {
    const inventoryBuilder = queryBuilder(BASE_INVENTORY); // available:10, reserved:2
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_available: 9, quantity_reserved: 0 }]));
    mockTables({ inventory: () => inventoryBuilder, inventory_transactions: () => queryBuilder([]), audit_log: () => queryBuilder([]) });

    // requesting 3, only 2 reserved -> shortfall of 1 drawn from available
    await inventoryService.consumePart(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 3, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID });

    expect(inventoryBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ quantity_reserved: 0, quantity_available: 9 })
    );
  });

  it('rejects with 400 when neither reserved nor available stock covers the request', async () => {
    mockTables({ inventory: () => queryBuilder(BASE_INVENTORY) }); // available:10, reserved:2 -> total 12

    await expect(
      inventoryService.consumePart(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 999, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('adjustInventory', () => {
  it('adds stock (adjustment_type=add) and records a receive transaction', async () => {
    const inventoryBuilder = queryBuilder(BASE_INVENTORY);
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_available: 15 }]));
    const transactionsBuilder = queryBuilder([]);
    mockTables({ inventory: () => inventoryBuilder, inventory_transactions: () => transactionsBuilder, audit_log: () => queryBuilder([]) });

    await inventoryService.adjustInventory(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 5, adjustment_type: 'add', location_id: LOCATION_ID });

    expect(inventoryBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ quantity_available: 15 }));
    expect(transactionsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ transaction_type: 'receive' }));
  });

  it('removes stock (adjustment_type=remove) and rejects if insufficient', async () => {
    mockTables({ inventory: () => queryBuilder(BASE_INVENTORY) });

    await expect(
      inventoryService.adjustInventory(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 999, adjustment_type: 'remove', location_id: LOCATION_ID })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('marks stock as damaged (adjustment_type=damage), moving available -> damaged', async () => {
    const inventoryBuilder = queryBuilder(BASE_INVENTORY);
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_available: 8, quantity_damaged: 2 }]));
    const transactionsBuilder = queryBuilder([]);
    mockTables({ inventory: () => inventoryBuilder, inventory_transactions: () => transactionsBuilder, audit_log: () => queryBuilder([]) });

    await inventoryService.adjustInventory(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 2, adjustment_type: 'damage', location_id: LOCATION_ID });

    expect(inventoryBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ quantity_available: 8, quantity_damaged: 2 }));
    expect(transactionsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ transaction_type: 'damage' }));
  });

  it('notifies fleet_manager/maintenance_supervisor/admin users when the result is at or below reorder_threshold', async () => {
    // BASE_INVENTORY: available 10, threshold 5 — removing 6 leaves 4, which is <= 5.
    const inventoryBuilder = queryBuilder(BASE_INVENTORY);
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_available: 4 }]));
    const notificationsBuilder = queryBuilder([{ id: 'notif-1' }]);
    mockTables({
      inventory: () => inventoryBuilder,
      inventory_transactions: () => queryBuilder([]),
      audit_log: () => queryBuilder([]),
      parts: () => queryBuilder({ name: 'Propeller blade' }),
      user_roles: () => queryBuilder([{ user_id: 'manager-1' }, { user_id: 'manager-2' }]),
      users: () => queryBuilder({ email: 'manager@acmefleet.test' }),
      notifications: () => notificationsBuilder,
    });

    await inventoryService.adjustInventory(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 6, adjustment_type: 'remove', location_id: LOCATION_ID });

    expect(notificationsBuilder.insert).toHaveBeenCalledTimes(2);
    expect(notificationsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'manager-1', type: 'low_stock' }));
    expect(notificationsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'manager-2', type: 'low_stock' }));
  });

  it('does not notify when the result stays above reorder_threshold', async () => {
    const inventoryBuilder = queryBuilder(BASE_INVENTORY);
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_INVENTORY, quantity_available: 9 }]));
    mockTables({
      inventory: () => inventoryBuilder,
      inventory_transactions: () => queryBuilder([]),
      audit_log: () => queryBuilder([]),
    });

    await inventoryService.adjustInventory(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 1, adjustment_type: 'remove', location_id: LOCATION_ID });
    // No `parts`/`user_roles`/`notifications` mocks registered — if the service queried
    // them anyway, mockTables would throw "Unexpected table in test" and fail this test.
  });

  it('disposes of already-damaged stock (adjustment_type=dispose)', async () => {
    const damagedInventory = { ...BASE_INVENTORY, quantity_damaged: 5 };
    const inventoryBuilder = queryBuilder(damagedInventory);
    inventoryBuilder.returning = jest.fn(() => Promise.resolve([{ ...damagedInventory, quantity_damaged: 2 }]));
    const transactionsBuilder = queryBuilder([]);
    mockTables({ inventory: () => inventoryBuilder, inventory_transactions: () => transactionsBuilder, audit_log: () => queryBuilder([]) });

    await inventoryService.adjustInventory(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 3, adjustment_type: 'dispose', location_id: LOCATION_ID });

    expect(inventoryBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ quantity_damaged: 2 }));
    expect(transactionsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ transaction_type: 'dispose' }));
  });

  it('rejects disposing more than what is marked damaged', async () => {
    mockTables({ inventory: () => queryBuilder(BASE_INVENTORY) }); // quantity_damaged: 0

    await expect(
      inventoryService.adjustInventory(ORG_ID, ACTOR_ID, { part_id: PART_ID, quantity: 1, adjustment_type: 'dispose', location_id: LOCATION_ID })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('getReorderAlerts', () => {
  it('returns parts at or below threshold with correct shortage_severity', async () => {
    const rows = [
      { part_id: 'p1', part_number: 'PART-001', name: 'Out of stock part', category: 'battery', quantity_available: 0, reorder_threshold: 10, reorder_quantity: 20, lead_time_days: 5, preferred_supplier_id: null },
      { part_id: 'p2', part_number: 'PART-002', name: 'Critical part', category: 'battery', quantity_available: 2, reorder_threshold: 10, reorder_quantity: 20, lead_time_days: 5, preferred_supplier_id: null },
      { part_id: 'p3', part_number: 'PART-003', name: 'Low part', category: 'battery', quantity_available: 8, reorder_threshold: 10, reorder_quantity: 20, lead_time_days: 5, preferred_supplier_id: null },
    ];
    mockTables({ inventory: () => queryBuilder(rows) });

    const alerts = await inventoryService.getReorderAlerts(ORG_ID);

    expect(alerts.find((a) => a.part_id === 'p1')?.shortage_severity).toBe('out_of_stock');
    expect(alerts.find((a) => a.part_id === 'p2')?.shortage_severity).toBe('critical');
    expect(alerts.find((a) => a.part_id === 'p3')?.shortage_severity).toBe('low');
  });

  it('sorts most critical shortage first', async () => {
    const rows = [
      { part_id: 'p-low', name: 'Low', category: 'x', quantity_available: 9, reorder_threshold: 10, reorder_quantity: 5, lead_time_days: 1, preferred_supplier_id: null },
      { part_id: 'p-out', name: 'Out', category: 'x', quantity_available: 0, reorder_threshold: 10, reorder_quantity: 5, lead_time_days: 1, preferred_supplier_id: null },
      { part_id: 'p-critical', name: 'Critical', category: 'x', quantity_available: 3, reorder_threshold: 10, reorder_quantity: 5, lead_time_days: 1, preferred_supplier_id: null },
    ];
    mockTables({ inventory: () => queryBuilder(rows) });

    const alerts = await inventoryService.getReorderAlerts(ORG_ID);

    expect(alerts.map((a) => a.part_id)).toEqual(['p-out', 'p-critical', 'p-low']);
  });
});

describe('getTransactions', () => {
  it('applies date range and transaction_type filters', async () => {
    const baseBuilder = queryBuilder([]);
    baseBuilder.clone = jest.fn(() => baseBuilder);
    mockTables({ inventory_transactions: () => baseBuilder });

    await inventoryService.getTransactions(ORG_ID, { transactionType: 'consume', dateFrom: '2026-01-01', dateTo: '2026-01-31' });

    expect(baseBuilder.andWhere).toHaveBeenCalledWith({ transaction_type: 'consume' });
    expect(baseBuilder.andWhere).toHaveBeenCalledWith('inventory_transactions.created_at', '>=', '2026-01-01');
    expect(baseBuilder.andWhere).toHaveBeenCalledWith('inventory_transactions.created_at', '<=', '2026-01-31');
  });
});

describe('multi-tenant isolation', () => {
  it('scopes getPartById to the organization and 404s across tenants', async () => {
    mockTables({ parts: () => queryBuilder(undefined) });

    await expect(inventoryService.getPartById(OTHER_ORG_ID, PART_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('scopes getParts list queries to the requesting organization', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await inventoryService.getParts(OTHER_ORG_ID, {});

    expect(countBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
    expect(dataBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
  });
});
