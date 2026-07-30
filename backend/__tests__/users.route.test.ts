import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as userService from '../src/services/user.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const TARGET_USER_ID = 'b1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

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

describe('auth guard on /api/v1/users', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/users');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/users', () => {
  it('returns the org-scoped user list for an admin', async () => {
    const result = { data: [{ id: TARGET_USER_ID, first_name: 'Sarah', last_name: 'Chen', email: 's@acmefleet.test', role: 'fleet_manager' }], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } };
    jest.spyOn(userService, 'getUsers').mockResolvedValue(result as never);

    const res = await request(app).get('/api/v1/users').set('Authorization', `Bearer ${signAccessToken(['admin'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(result.data);
    expect(userService.getUsers).toHaveBeenCalledWith(ORG_ID, expect.objectContaining({}));
  });

  it('rejects a non-admin role with 403', async () => {
    const spy = jest.spyOn(userService, 'getUsers');

    const res = await request(app).get('/api/v1/users').set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`);

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/v1/users/:id/role', () => {
  it('updates the role for an admin', async () => {
    const updated = { id: TARGET_USER_ID, first_name: 'Sarah', last_name: 'Chen', email: 's@acmefleet.test', role: 'maintenance_supervisor' };
    jest.spyOn(userService, 'updateUserRole').mockResolvedValue(updated as never);

    const res = await request(app)
      .patch(`/api/v1/users/${TARGET_USER_ID}/role`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ role: 'maintenance_supervisor' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
    expect(userService.updateUserRole).toHaveBeenCalledWith(ORG_ID, USER_ID, TARGET_USER_ID, 'maintenance_supervisor');
  });

  it('rejects an invalid role with 400', async () => {
    const spy = jest.spyOn(userService, 'updateUserRole');

    const res = await request(app)
      .patch(`/api/v1/users/${TARGET_USER_ID}/role`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ role: 'super_admin' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('maps a service-thrown self-change block (400) to the HTTP response', async () => {
    jest.spyOn(userService, 'updateUserRole').mockImplementation(() => {
      throw new AppError('Cannot change your own role', 400);
    });

    const res = await request(app)
      .patch(`/api/v1/users/${TARGET_USER_ID}/role`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ role: 'admin' });

    expect(res.status).toBe(400);
  });

  it('rejects a non-admin role with 403', async () => {
    const spy = jest.spyOn(userService, 'updateUserRole');

    const res = await request(app)
      .patch(`/api/v1/users/${TARGET_USER_ID}/role`)
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ role: 'admin' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});
