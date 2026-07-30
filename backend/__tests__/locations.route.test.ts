import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as locationService from '../src/services/location.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';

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

describe('auth guard on /api/v1/locations', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/locations');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/locations', () => {
  it('returns the org-scoped location list for any authenticated role', async () => {
    const locations = [{ id: 'loc-1', name: 'Central Warehouse', address: 'Columbus, OH', location_type: 'warehouse' }];
    jest.spyOn(locationService, 'getLocations').mockResolvedValue(locations);

    const res = await request(app).get('/api/v1/locations').set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(locations);
    expect(locationService.getLocations).toHaveBeenCalledWith(ORG_ID);
  });

  it('sets a cache-control header since locations rarely change', async () => {
    jest.spyOn(locationService, 'getLocations').mockResolvedValue([]);

    const res = await request(app).get('/api/v1/locations').set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.headers['cache-control']).toContain('max-age=300');
  });
});

describe('POST /api/v1/locations', () => {
  it('creates a location for an admin/manager role', async () => {
    const created = { id: 'loc-2', name: 'New Depot', code: 'NEW-DEPOT', organization_id: ORG_ID };
    jest.spyOn(locationService, 'createLocation').mockResolvedValue(created as never);

    const res = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ name: 'New Depot', address: '1 Depot Rd' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
    expect(locationService.createLocation).toHaveBeenCalledWith(ORG_ID, USER_ID, expect.objectContaining({ name: 'New Depot', address: '1 Depot Rd' }));
  });

  it('rejects a non-admin/manager role with 403', async () => {
    const spy = jest.spyOn(locationService, 'createLocation');

    const res = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ name: 'New Depot' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a missing name with 400', async () => {
    const spy = jest.spyOn(locationService, 'createLocation');

    const res = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ address: '1 Depot Rd' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('maps a service-thrown duplicate (409) to the HTTP response', async () => {
    jest.spyOn(locationService, 'createLocation').mockImplementation(() => {
      throw new AppError('A location with this name already exists in the organization', 409);
    });

    const res = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ name: 'Central Warehouse' });

    expect(res.status).toBe(409);
  });
});
