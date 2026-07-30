import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as organizationService from '../src/services/organization.service';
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

describe('auth guard on /api/v1/organizations', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/organizations/me');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/organizations/me', () => {
  it('returns the requesting user\'s organization for any authenticated role', async () => {
    const org = { id: ORG_ID, name: 'Acme Fleet Services', slug: 'acme-fleet', created_at: new Date(), subscription_status: 'active', plan: null };
    jest.spyOn(organizationService, 'getMyOrganization').mockResolvedValue(org);

    const res = await request(app).get('/api/v1/organizations/me').set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Acme Fleet Services');
    expect(organizationService.getMyOrganization).toHaveBeenCalledWith(ORG_ID);
  });

  it('does not require any specific role', async () => {
    jest.spyOn(organizationService, 'getMyOrganization').mockResolvedValue({
      id: ORG_ID,
      name: 'Acme Fleet Services',
      slug: 'acme-fleet',
      created_at: new Date(),
      subscription_status: 'active',
      plan: null,
    });

    const res = await request(app).get('/api/v1/organizations/me').set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
  });

  it('maps a service-thrown 404 to the HTTP response', async () => {
    jest.spyOn(organizationService, 'getMyOrganization').mockImplementation(() => {
      throw new AppError('Organization not found', 404);
    });

    const res = await request(app).get('/api/v1/organizations/me').set('Authorization', `Bearer ${signAccessToken(['admin'])}`);

    expect(res.status).toBe(404);
  });
});
