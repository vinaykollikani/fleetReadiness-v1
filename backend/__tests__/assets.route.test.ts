import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import db from '../src/config/database';
import { getRedisClient } from '../src/config/redis';
import * as assetService from '../src/services/asset.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const ASSET_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

function signAccessToken(roles: string[]) {
  return jwt.sign(
    { sub: USER_ID, organizationId: ORG_ID, roles, jti: 'jti-1', type: 'access' },
    JWT_SECRET,
    { expiresIn: '15m' }
  );
}

const mockDb = db as unknown as jest.Mock;
const mockGetRedisClient = getRedisClient as jest.Mock;

beforeEach(() => {
  // No token is ever blacklisted in these tests.
  mockGetRedisClient.mockResolvedValue({ get: jest.fn().mockResolvedValue(null) });
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('auth guard on /api/v1/assets', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/assets');
    expect(res.status).toBe(401);
  });

  it('rejects a malformed bearer token', async () => {
    const res = await request(app).get('/api/v1/assets').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/assets', () => {
  it('creates an asset for a manager-level role', async () => {
    const created = {
      id: ASSET_ID,
      organization_id: ORG_ID,
      code: 'DRONE-001',
      name: 'Phantom 4',
      asset_type: 'drone',
      status: 'active',
      readiness: { code: 'ready', color: '#10b981' },
    };
    jest.spyOn(assetService, 'createAsset').mockResolvedValue(created as any);

    const res = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ code: 'DRONE-001', name: 'Phantom 4', asset_type: 'drone', status: 'active' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
    expect(assetService.createAsset).toHaveBeenCalledWith(ORG_ID, USER_ID, expect.objectContaining({ code: 'DRONE-001' }));
  });

  it('rejects a technician (insufficient role) with 403', async () => {
    const spy = jest.spyOn(assetService, 'createAsset');

    const res = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ code: 'DRONE-001', name: 'Phantom 4', asset_type: 'drone' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects invalid input with 400 and does not call the service', async () => {
    const spy = jest.spyOn(assetService, 'createAsset');

    const res = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ name: 'Missing code and type' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('maps a service-thrown 409 (duplicate code) to the HTTP response', async () => {
    jest.spyOn(assetService, 'createAsset').mockImplementation(() => {
      throw new AppError('Asset code "DRONE-001" already exists in this organization', 409);
    });

    const res = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ code: 'DRONE-001', name: 'Phantom 4', asset_type: 'drone' });

    expect(res.status).toBe(409);
  });
});

describe('GET /api/v1/assets', () => {
  it('lists assets with pagination for any authenticated role', async () => {
    const listResult = {
      data: [{ id: ASSET_ID, code: 'DRONE-001', name: 'Phantom 4', status: 'active', readiness: { code: 'ready', color: '#10b981' } }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    };
    jest.spyOn(assetService, 'listAssets').mockResolvedValue(listResult as any);

    const res = await request(app)
      .get('/api/v1/assets?status=active&search=phantom')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(listResult);
    expect(assetService.listAssets).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG_ID, status: 'active', search: 'phantom', page: 1, limit: 20 })
    );
  });

  it('rejects an out-of-range limit with 400', async () => {
    const res = await request(app)
      .get('/api/v1/assets?limit=500')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/assets/:id', () => {
  it('returns a single asset', async () => {
    const asset = { id: ASSET_ID, code: 'DRONE-001', components: [], readiness: { code: 'ready', color: '#10b981' } };
    jest.spyOn(assetService, 'getAssetById').mockResolvedValue(asset as any);

    const res = await request(app)
      .get(`/api/v1/assets/${ASSET_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(asset);
  });

  it('returns 404 when the service reports the asset missing', async () => {
    jest.spyOn(assetService, 'getAssetById').mockImplementation(() => {
      throw new AppError('Asset not found', 404);
    });

    const res = await request(app)
      .get(`/api/v1/assets/${ASSET_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(404);
  });

  it('rejects a non-uuid id with 400', async () => {
    const res = await request(app)
      .get('/api/v1/assets/not-a-uuid')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/assets/:id/lifecycle', () => {
  it('returns lifecycle events', async () => {
    const events = [{ id: 'evt-1', action: 'create', before_state: null, after_state: {}, created_at: new Date().toISOString(), performed_by: null }];
    jest.spyOn(assetService, 'getAssetLifecycle').mockResolvedValue(events as any);

    const res = await request(app)
      .get(`/api/v1/assets/${ASSET_ID}/lifecycle`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(events);
  });
});

describe('PATCH /api/v1/assets/:id', () => {
  it('updates an asset for a manager-level role', async () => {
    const updated = { id: ASSET_ID, status: 'maintenance', readiness: { code: 'caution', color: '#f59e0b' } };
    jest.spyOn(assetService, 'updateAsset').mockResolvedValue(updated as any);

    const res = await request(app)
      .patch(`/api/v1/assets/${ASSET_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ status: 'maintenance' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('rejects an empty update body with 400', async () => {
    const res = await request(app)
      .patch(`/api/v1/assets/${ASSET_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it('rejects a viewer role with 403', async () => {
    const res = await request(app)
      .patch(`/api/v1/assets/${ASSET_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`)
      .send({ status: 'maintenance' });

    expect(res.status).toBe(403);
  });
});

describe('DELETE /api/v1/assets/:id', () => {
  it('soft-deletes an asset for a manager-level role', async () => {
    jest.spyOn(assetService, 'softDeleteAsset').mockResolvedValue(undefined);

    const res = await request(app)
      .delete(`/api/v1/assets/${ASSET_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`);

    expect(res.status).toBe(204);
    expect(assetService.softDeleteAsset).toHaveBeenCalledWith(ORG_ID, USER_ID, ASSET_ID);
  });

  it('rejects a technician role with 403 and does not call the service', async () => {
    const spy = jest.spyOn(assetService, 'softDeleteAsset');

    const res = await request(app)
      .delete(`/api/v1/assets/${ASSET_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});
