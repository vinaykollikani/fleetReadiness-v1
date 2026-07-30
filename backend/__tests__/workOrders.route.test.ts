import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as workOrderService from '../src/services/workOrder.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const WORK_ORDER_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const CASE_ID = 'b1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const TECH_ID = 'c1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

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

describe('auth guard on /api/v1/work-orders', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/work-orders');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/work-orders', () => {
  it('creates a work order for a supervisor role', async () => {
    const created = { id: WORK_ORDER_ID, work_order_number: 'WO-2026-000001', status: 'assigned' };
    jest.spyOn(workOrderService, 'createWorkOrder').mockResolvedValue(created as never);

    const res = await request(app)
      .post('/api/v1/work-orders')
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ case_id: CASE_ID, title: 'Replace propeller', priority: 'high' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
    expect(workOrderService.createWorkOrder).toHaveBeenCalledWith(
      ORG_ID,
      USER_ID,
      expect.objectContaining({ case_id: CASE_ID, title: 'Replace propeller', priority: 'high' })
    );
  });

  it('maps a service-thrown 404 (case not found / wrong org) to the HTTP response', async () => {
    jest.spyOn(workOrderService, 'createWorkOrder').mockImplementation(() => {
      throw new AppError('Case not found', 404);
    });

    const res = await request(app)
      .post('/api/v1/work-orders')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ case_id: CASE_ID, title: 'Replace propeller', priority: 'high' });

    expect(res.status).toBe(404);
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(workOrderService, 'createWorkOrder');

    const res = await request(app)
      .post('/api/v1/work-orders')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ case_id: CASE_ID, title: 'Replace propeller', priority: 'high' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a missing required field (title) with 400', async () => {
    const spy = jest.spyOn(workOrderService, 'createWorkOrder');

    const res = await request(app)
      .post('/api/v1/work-orders')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ case_id: CASE_ID, priority: 'high' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/work-orders/:id', () => {
  it('returns a single work order', async () => {
    const workOrder = { id: WORK_ORDER_ID, work_order_number: 'WO-2026-000001', case: {}, asset: {}, assignee: null, auditTrail: [] };
    jest.spyOn(workOrderService, 'getWorkOrderById').mockResolvedValue(workOrder as never);

    const res = await request(app)
      .get(`/api/v1/work-orders/${WORK_ORDER_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(workOrder);
  });

  it('returns 404 when the service reports the work order missing', async () => {
    jest.spyOn(workOrderService, 'getWorkOrderById').mockImplementation(() => {
      throw new AppError('Work order not found', 404);
    });

    const res = await request(app)
      .get(`/api/v1/work-orders/${WORK_ORDER_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(404);
  });
});

describe('GET /api/v1/work-orders/stats', () => {
  it('returns dashboard metrics', async () => {
    const stats = { total: 5, by_status: {}, avg_completion_hours: 3.5, completed_this_week: 1, my_open_orders: 2 };
    jest.spyOn(workOrderService, 'getWorkOrderStats').mockResolvedValue(stats as never);

    const res = await request(app)
      .get('/api/v1/work-orders/stats')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(stats);
  });
});

describe('GET /api/v1/work-orders', () => {
  it('passes my_orders=true through to the service as a boolean', async () => {
    const listResult = { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
    jest.spyOn(workOrderService, 'getWorkOrders').mockResolvedValue(listResult as never);

    const res = await request(app)
      .get('/api/v1/work-orders?my_orders=true')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
    expect(workOrderService.getWorkOrders).toHaveBeenCalledWith(
      ORG_ID,
      expect.objectContaining({ myOrders: true, requestingUserId: USER_ID })
    );
  });
});

describe('PATCH /api/v1/work-orders/:id', () => {
  it('allows a technician to update status, notes, parts_used, and photo_urls', async () => {
    const updated = { id: WORK_ORDER_ID, status: 'in_progress' };
    jest.spyOn(workOrderService, 'updateWorkOrder').mockResolvedValue(updated as never);

    const res = await request(app)
      .patch(`/api/v1/work-orders/${WORK_ORDER_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ status: 'in_progress', notes: 'Started work', parts_used: [], photo_urls: [] });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('blocks a technician from setting manager-only fields (assigned_to/priority/estimated_hours) with 403', async () => {
    const spy = jest.spyOn(workOrderService, 'updateWorkOrder');

    const res = await request(app)
      .patch(`/api/v1/work-orders/${WORK_ORDER_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ assigned_to: TECH_ID });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('allows a manager to set assigned_to, priority, and estimated_hours', async () => {
    const updated = { id: WORK_ORDER_ID, priority: 'critical' };
    jest.spyOn(workOrderService, 'updateWorkOrder').mockResolvedValue(updated as never);

    const res = await request(app)
      .patch(`/api/v1/work-orders/${WORK_ORDER_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ assigned_to: TECH_ID, priority: 'critical', estimated_hours: 3 });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('maps a service-thrown invalid transition to 409', async () => {
    jest.spyOn(workOrderService, 'updateWorkOrder').mockImplementation(() => {
      throw new AppError('Invalid transition: assigned → in_progress', 409);
    });

    const res = await request(app)
      .patch(`/api/v1/work-orders/${WORK_ORDER_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ status: 'in_progress' });

    expect(res.status).toBe(409);
  });

  it('rejects an unauthenticated-for-this-route role (viewer) with 403', async () => {
    const spy = jest.spyOn(workOrderService, 'updateWorkOrder');

    const res = await request(app)
      .patch(`/api/v1/work-orders/${WORK_ORDER_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`)
      .send({ status: 'in_progress' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/work-orders/:id/photos', () => {
  it('uploads photos and returns the merged photo_urls array', async () => {
    jest.spyOn(workOrderService, 'addWorkOrderPhotos').mockResolvedValue(['https://s3.test/work-orders/org-1/new.jpg']);

    const res = await request(app)
      .post(`/api/v1/work-orders/${WORK_ORDER_ID}/photos`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .attach('photos', Buffer.from('fake-image-bytes'), { filename: 'photo1.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(200);
    expect(res.body.data.photo_urls).toEqual(['https://s3.test/work-orders/org-1/new.jpg']);
  });

  it('rejects a non-image file upload with 400', async () => {
    const spy = jest.spyOn(workOrderService, 'addWorkOrderPhotos');

    const res = await request(app)
      .post(`/api/v1/work-orders/${WORK_ORDER_ID}/photos`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .attach('photos', Buffer.from('not-an-image'), { filename: 'notes.txt', contentType: 'text/plain' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});
