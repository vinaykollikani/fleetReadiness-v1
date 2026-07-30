import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as inventoryService from '../src/services/inventory.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const PART_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const LOCATION_ID = 'b1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const WORK_ORDER_ID = 'c1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

function signAccessToken(roles: string[]) {
  return jwt.sign({ sub: USER_ID, organizationId: ORG_ID, roles, jti: 'jti-1', type: 'access' }, JWT_SECRET, { expiresIn: '15m' });
}

const mockGetRedisClient = getRedisClient as jest.Mock;

beforeEach(() => {
  mockGetRedisClient.mockResolvedValue({ get: jest.fn().mockResolvedValue(null) });
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('auth guard on /api/v1/parts', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/parts');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/parts', () => {
  it('creates a part for a manager role', async () => {
    const created = { id: PART_ID, part_number: 'PART-001', name: 'Propeller blade', inventory: null };
    jest.spyOn(inventoryService, 'createPart').mockResolvedValue(created as never);

    const res = await request(app)
      .post('/api/v1/parts')
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ part_number: 'PART-001', name: 'Propeller blade', category: 'propeller', unit_cost: 25 });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
  });

  it('maps a service-thrown duplicate (409) to the HTTP response', async () => {
    jest.spyOn(inventoryService, 'createPart').mockImplementation(() => {
      throw new AppError('A part with this part_number already exists in the organization', 409);
    });

    const res = await request(app)
      .post('/api/v1/parts')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ part_number: 'PART-001', name: 'Propeller blade', category: 'propeller', unit_cost: 25 });

    expect(res.status).toBe(409);
  });

  it('rejects missing required fields with 400', async () => {
    const spy = jest.spyOn(inventoryService, 'createPart');

    const res = await request(app)
      .post('/api/v1/parts')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ name: 'Propeller blade' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(inventoryService, 'createPart');

    const res = await request(app)
      .post('/api/v1/parts')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ part_number: 'PART-001', name: 'Propeller blade', category: 'propeller', unit_cost: 25 });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/parts', () => {
  it('lists parts for any authenticated role', async () => {
    const listResult = { data: [{ id: PART_ID, name: 'Propeller blade', stock_status: 'in_stock' }], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } };
    jest.spyOn(inventoryService, 'getParts').mockResolvedValue(listResult as never);

    const res = await request(app)
      .get('/api/v1/parts?low_stock=true')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(listResult);
    expect(inventoryService.getParts).toHaveBeenCalledWith(ORG_ID, expect.objectContaining({ lowStock: true }));
  });
});

describe('GET /api/v1/parts/:id', () => {
  it('returns full part detail', async () => {
    const part = { id: PART_ID, name: 'Propeller blade', inventoryByLocation: [], recentTransactions: [] };
    jest.spyOn(inventoryService, 'getPartById').mockResolvedValue(part as never);

    const res = await request(app)
      .get(`/api/v1/parts/${PART_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(part);
  });

  it('returns 404 when the part is missing or belongs to another org', async () => {
    jest.spyOn(inventoryService, 'getPartById').mockImplementation(() => {
      throw new AppError('Part not found', 404);
    });

    const res = await request(app)
      .get(`/api/v1/parts/${PART_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(404);
  });
});

describe('GET /api/v1/inventory', () => {
  it('lists inventory records filtered by stock_status', async () => {
    const listResult = { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
    jest.spyOn(inventoryService, 'getInventory').mockResolvedValue(listResult);

    const res = await request(app)
      .get('/api/v1/inventory?stock_status=low_stock')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(inventoryService.getInventory).toHaveBeenCalledWith(ORG_ID, expect.objectContaining({ stockStatus: 'low_stock' }));
  });
});

describe('POST /api/v1/inventory/consume', () => {
  it('consumes stock for a technician role', async () => {
    const updated = { id: 'inv-1', quantity_available: 8, quantity_reserved: 0 };
    jest.spyOn(inventoryService, 'consumePart').mockResolvedValue(updated as never);

    const res = await request(app)
      .post('/api/v1/inventory/consume')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ part_id: PART_ID, quantity: 2, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('maps a service-thrown insufficient-stock error to 400', async () => {
    jest.spyOn(inventoryService, 'consumePart').mockImplementation(() => {
      throw new AppError('Insufficient stock: 2 available to consume', 400);
    });

    const res = await request(app)
      .post('/api/v1/inventory/consume')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ part_id: PART_ID, quantity: 999, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/inventory/reorder-alerts', () => {
  it('returns reorder alerts for any authenticated role', async () => {
    const alerts = [
      { part_id: PART_ID, part_number: 'PART-001', name: 'Propeller blade', category: 'propeller', quantity_available: 2, reorder_threshold: 10, reorder_quantity: 20, supplier_name: null, lead_time_days: 5, suggested_order_quantity: 20, shortage_severity: 'critical' },
    ];
    jest.spyOn(inventoryService, 'getReorderAlerts').mockResolvedValue(alerts as never);

    const res = await request(app)
      .get('/api/v1/inventory/reorder-alerts')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(alerts);
  });
});

describe('POST /api/v1/inventory/reserve', () => {
  it('reserves stock when enough is available', async () => {
    const updated = { id: 'inv-1', quantity_available: 5, quantity_reserved: 7 };
    jest.spyOn(inventoryService, 'reservePart').mockResolvedValue(updated as never);

    const res = await request(app)
      .post('/api/v1/inventory/reserve')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ part_id: PART_ID, quantity: 5, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('maps a service-thrown insufficient-stock error to 400', async () => {
    jest.spyOn(inventoryService, 'reservePart').mockImplementation(() => {
      throw new AppError('Insufficient stock: 3 available', 400);
    });

    const res = await request(app)
      .post('/api/v1/inventory/reserve')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ part_id: PART_ID, quantity: 999, work_order_id: WORK_ORDER_ID, location_id: LOCATION_ID });

    expect(res.status).toBe(400);
  });

  it('rejects a missing location_id with 400 (required, unlike the original spec)', async () => {
    const spy = jest.spyOn(inventoryService, 'reservePart');

    const res = await request(app)
      .post('/api/v1/inventory/reserve')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ part_id: PART_ID, quantity: 5, work_order_id: WORK_ORDER_ID });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/inventory/adjust', () => {
  it('allows a manager (fleet_manager) to adjust inventory', async () => {
    const updated = { id: 'inv-1', quantity_available: 15 };
    jest.spyOn(inventoryService, 'adjustInventory').mockResolvedValue(updated as never);

    const res = await request(app)
      .post('/api/v1/inventory/adjust')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ part_id: PART_ID, quantity: 5, adjustment_type: 'add', location_id: LOCATION_ID });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('rejects a technician role with 403 (role restriction)', async () => {
    const spy = jest.spyOn(inventoryService, 'adjustInventory');

    const res = await request(app)
      .post('/api/v1/inventory/adjust')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ part_id: PART_ID, quantity: 5, adjustment_type: 'add', location_id: LOCATION_ID });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a maintenance_supervisor role with 403 (spec scopes this tighter: manager/admin only)', async () => {
    const spy = jest.spyOn(inventoryService, 'adjustInventory');

    const res = await request(app)
      .post('/api/v1/inventory/adjust')
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ part_id: PART_ID, quantity: 5, adjustment_type: 'add', location_id: LOCATION_ID });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/inventory/transactions', () => {
  it('applies a date range filter', async () => {
    const listResult = { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
    jest.spyOn(inventoryService, 'getTransactions').mockResolvedValue(listResult);

    const res = await request(app)
      .get('/api/v1/inventory/transactions?date_from=2026-01-01&date_to=2026-01-31')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(inventoryService.getTransactions).toHaveBeenCalledWith(
      ORG_ID,
      expect.objectContaining({ dateFrom: expect.stringContaining('2026-01-01'), dateTo: expect.stringContaining('2026-01-31') })
    );
  });

  it('rejects an invalid date with 400', async () => {
    const res = await request(app)
      .get('/api/v1/inventory/transactions?date_from=not-a-date')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});
