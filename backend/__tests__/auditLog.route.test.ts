import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import db from '../src/config/database';
import { getRedisClient } from '../src/config/redis';
import * as auditService from '../src/services/audit.service';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const CASE_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

function signAccessToken(roles: string[]) {
  return jwt.sign({ sub: USER_ID, organizationId: ORG_ID, roles, jti: 'jti-1', type: 'access' }, JWT_SECRET, { expiresIn: '15m' });
}

const mockGetRedisClient = getRedisClient as jest.Mock;
const mockDb = db as unknown as jest.Mock;

beforeEach(() => {
  mockGetRedisClient.mockResolvedValue({ get: jest.fn().mockResolvedValue(null) });
});

afterEach(() => {
  jest.clearAllMocks();
  mockDb.mockReset();
});

describe('GET /api/v1/audit-log', () => {
  it('allows a fleet_manager to list entries', async () => {
    const listResult = { data: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 0 } };
    jest.spyOn(auditService, 'getAuditLog').mockResolvedValue(listResult);

    const res = await request(app)
      .get('/api/v1/audit-log')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(listResult);
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(auditService, 'getAuditLog');

    const res = await request(app)
      .get('/api/v1/audit-log')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/audit-log/:entity_type/:entity_id', () => {
  it('returns all entries for the entity', async () => {
    const entries = [{ id: 'audit-1', action: 'case_created' }];
    jest.spyOn(auditService, 'getAuditLogForEntity').mockResolvedValue(entries as never);

    const res = await request(app)
      .get(`/api/v1/audit-log/case/${CASE_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(entries);
  });
});

describe('GET /api/v1/audit-log/export', () => {
  it('streams a CSV response for an admin', async () => {
    mockDb.mockImplementation((table: string) => {
      if (table === 'users') {
        return { where: () => ({ select: () => Promise.resolve([{ id: USER_ID, first_name: 'Sarah', last_name: 'Chen', email: 'sarah@acmefleet.test' }]) }) };
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    jest.spyOn(auditService, 'getAuditLogExportQuery').mockReturnValue({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      stream: () =>
        [
          {
            created_at: '2026-01-15T00:00:00.000Z',
            entity_type: 'case',
            entity_id: CASE_ID,
            action: 'case_updated',
            user_id: USER_ID,
            before_state: { status: 'open' },
            after_state: { status: 'assigned' },
          },
        ] as never,
    } as never);

    const res = await request(app)
      .get('/api/v1/audit-log/export?date_from=2026-01-01&date_to=2026-01-31')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('audit-log-2026-01-01-2026-01-31.csv');
    expect(res.text).toContain('timestamp,entity_type,entity_id,action,user_name,user_email,before_state,after_state');
    expect(res.text).toContain('Sarah Chen');
  });

  it('rejects a fleet_manager (export is admin-only) with 403', async () => {
    const spy = jest.spyOn(auditService, 'getAuditLogExportQuery');

    const res = await request(app)
      .get('/api/v1/audit-log/export?date_from=2026-01-01&date_to=2026-01-31')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`);

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a missing required date_from/date_to with 400', async () => {
    const res = await request(app)
      .get('/api/v1/audit-log/export')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`);

    expect(res.status).toBe(400);
  });
});
