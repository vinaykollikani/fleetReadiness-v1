import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as maintenanceService from '../src/services/maintenance.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const CASE_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const ASSET_ID = 'b1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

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

describe('auth guard on /api/v1/cases', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/cases');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/cases', () => {
  it('creates a case for a supervisor role', async () => {
    const created = { id: CASE_ID, case_number: 'MAINT-2026-000001', status: 'open', sla_status: { status: 'green', label: 'On Track' } };
    jest.spyOn(maintenanceService, 'createCase').mockResolvedValue(created as never);

    const res = await request(app)
      .post('/api/v1/cases')
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ asset_id: ASSET_ID, title: 'Repair drone', priority: 'high' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
    expect(maintenanceService.createCase).toHaveBeenCalledWith(
      ORG_ID,
      USER_ID,
      expect.objectContaining({ asset_id: ASSET_ID, title: 'Repair drone', priority: 'high' })
    );
  });

  it('rejects missing required fields with 400', async () => {
    const spy = jest.spyOn(maintenanceService, 'createCase');

    const res = await request(app)
      .post('/api/v1/cases')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ title: 'Repair drone' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('maps a service-thrown 404 (asset not in org) to the HTTP response', async () => {
    jest.spyOn(maintenanceService, 'createCase').mockImplementation(() => {
      throw new AppError('Asset not found', 404);
    });

    const res = await request(app)
      .post('/api/v1/cases')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ asset_id: ASSET_ID, title: 'Repair drone', priority: 'high' });

    expect(res.status).toBe(404);
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(maintenanceService, 'createCase');

    const res = await request(app)
      .post('/api/v1/cases')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ asset_id: ASSET_ID, title: 'Repair drone', priority: 'high' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/cases', () => {
  it('lists cases with filters and pagination for any authenticated role', async () => {
    const listResult = {
      data: [{ id: CASE_ID, case_number: 'MAINT-2026-000001', status: 'open' }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    };
    jest.spyOn(maintenanceService, 'getCases').mockResolvedValue(listResult as never);

    const res = await request(app)
      .get('/api/v1/cases?status=open&priority=high&slaStatus=overdue')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(listResult);
    expect(maintenanceService.getCases).toHaveBeenCalledWith(
      ORG_ID,
      expect.objectContaining({ status: 'open', priority: 'high', slaStatus: 'overdue', page: 1, limit: 20 })
    );
  });

  it('rejects an out-of-range limit with 400', async () => {
    const res = await request(app)
      .get('/api/v1/cases?limit=500')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/cases/:id', () => {
  it('returns a single case', async () => {
    const maintenanceCase = { id: CASE_ID, case_number: 'MAINT-2026-000001', asset: {}, auditTrail: [] };
    jest.spyOn(maintenanceService, 'getCaseById').mockResolvedValue(maintenanceCase as never);

    const res = await request(app)
      .get(`/api/v1/cases/${CASE_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(maintenanceCase);
  });

  it('returns 404 when the case is missing or belongs to another org', async () => {
    jest.spyOn(maintenanceService, 'getCaseById').mockImplementation(() => {
      throw new AppError('Case not found', 404);
    });

    const res = await request(app)
      .get(`/api/v1/cases/${CASE_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(404);
  });

  it('rejects a non-uuid id with 400', async () => {
    const res = await request(app)
      .get('/api/v1/cases/not-a-uuid')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/v1/cases/:id', () => {
  it('applies a valid transition for a manager role', async () => {
    const updated = { id: CASE_ID, status: 'on_hold' };
    jest.spyOn(maintenanceService, 'updateCase').mockResolvedValue(updated as never);

    const res = await request(app)
      .patch(`/api/v1/cases/${CASE_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ status: 'on_hold' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('maps a service-thrown invalid transition to 409', async () => {
    jest.spyOn(maintenanceService, 'updateCase').mockImplementation(() => {
      throw new AppError('Invalid transition: completed → open', 409);
    });

    const res = await request(app)
      .patch(`/api/v1/cases/${CASE_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ status: 'open' });

    expect(res.status).toBe(409);
  });

  it('rejects an empty update body with 400', async () => {
    const res = await request(app)
      .patch(`/api/v1/cases/${CASE_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it('rejects an unauthorized role (technician) with 403', async () => {
    const spy = jest.spyOn(maintenanceService, 'updateCase');

    const res = await request(app)
      .patch(`/api/v1/cases/${CASE_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ status: 'on_hold' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/cases/stats', () => {
  it('returns dashboard metrics', async () => {
    const stats = { total: 5, by_status: {}, by_priority: {}, overdue: 1, due_soon: 2, avg_resolution_hours: 10 };
    jest.spyOn(maintenanceService, 'getCaseStats').mockResolvedValue(stats as never);

    const res = await request(app)
      .get('/api/v1/cases/stats')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(stats);
  });
});
