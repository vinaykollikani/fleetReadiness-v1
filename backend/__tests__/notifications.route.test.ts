import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import db from '../src/config/database';
import { getRedisClient } from '../src/config/redis';
import * as notificationService from '../src/services/notification.service';
import { INTERNAL_SERVICE_SECRET } from '../src/config/secrets';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const NOTIFICATION_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const TARGET_USER_ID = 'b1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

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

describe('auth guard on /api/v1/notifications', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/notifications');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/notifications', () => {
  it('lists notifications with unread_count for the requesting user', async () => {
    const result = { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 }, unread_count: 2 };
    jest.spyOn(notificationService, 'getNotifications').mockResolvedValue(result);

    const res = await request(app)
      .get('/api/v1/notifications?read=false')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(result);
    expect(notificationService.getNotifications).toHaveBeenCalledWith(ORG_ID, USER_ID, expect.objectContaining({ read: false }));
  });
});

describe('PATCH /api/v1/notifications/:id/read', () => {
  it('marks a notification as read', async () => {
    const updated = { id: NOTIFICATION_ID, read_at: new Date().toISOString() };
    jest.spyOn(notificationService, 'markNotificationRead').mockResolvedValue(updated as never);

    const res = await request(app)
      .patch(`/api/v1/notifications/${NOTIFICATION_ID}/read`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('returns 404 when the notification does not belong to the requesting user', async () => {
    jest.spyOn(notificationService, 'markNotificationRead').mockImplementation(() => {
      throw new AppError('Notification not found', 404);
    });

    const res = await request(app)
      .patch(`/api/v1/notifications/${NOTIFICATION_ID}/read`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/v1/notifications/read-all', () => {
  it('marks all unread notifications as read and returns the count', async () => {
    jest.spyOn(notificationService, 'markAllNotificationsRead').mockResolvedValue(5);

    const res = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ updated: 5 });
  });
});

describe('POST /api/v1/notifications (internal service only)', () => {
  it('rejects a request without the internal-service secret header', async () => {
    const spy = jest.spyOn(notificationService, 'createNotification');

    const res = await request(app)
      .post('/api/v1/notifications')
      .send({ user_id: TARGET_USER_ID, title: 'Test', type: 'system' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a request with the wrong secret', async () => {

    const res = await request(app)
      .post('/api/v1/notifications')
      .set('x-internal-service', 'definitely-not-the-secret')
      .send({ user_id: TARGET_USER_ID, title: 'Test', type: 'system' });

    expect(res.status).toBe(403);
  });

  it('creates a notification when the secret matches, deriving organization from the target user', async () => {
    mockDb.mockImplementation((table: string) => {
      if (table === 'users') {
        return { where: () => ({ first: () => Promise.resolve({ id: TARGET_USER_ID, organization_id: ORG_ID }) }) };
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    jest.spyOn(notificationService, 'createNotification').mockResolvedValue(undefined);

    const res = await request(app)
      .post('/api/v1/notifications')
      .set('x-internal-service', INTERNAL_SERVICE_SECRET)
      .send({ user_id: TARGET_USER_ID, title: 'Test', type: 'system' });

    expect(res.status).toBe(201);
    expect(notificationService.createNotification).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ organizationId: ORG_ID, userId: TARGET_USER_ID })
    );
  });

  it('returns 404 when the target user_id does not exist', async () => {
    mockDb.mockImplementation((table: string) => {
      if (table === 'users') {
        return { where: () => ({ first: () => Promise.resolve(undefined) }) };
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    const spy = jest.spyOn(notificationService, 'createNotification');

    const res = await request(app)
      .post('/api/v1/notifications')
      .set('x-internal-service', INTERNAL_SERVICE_SECRET)
      .send({ user_id: TARGET_USER_ID, title: 'Test', type: 'system' });

    expect(res.status).toBe(404);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects invalid input (bad type) with 400', async () => {
    const spy = jest.spyOn(notificationService, 'createNotification');

    const res = await request(app)
      .post('/api/v1/notifications')
      .set('x-internal-service', INTERNAL_SERVICE_SECRET)
      .send({ user_id: TARGET_USER_ID, title: 'Test', type: 'not-a-real-type' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});
