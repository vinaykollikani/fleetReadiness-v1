import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import db from '../src/config/database';
import { getRedisClient } from '../src/config/redis';
import * as defectService from '../src/services/defect.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const DEFECT_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const ASSET_ID = 'b1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
const CASE_ID = 'c1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

function signAccessToken(roles: string[]) {
  return jwt.sign({ sub: USER_ID, organizationId: ORG_ID, roles, jti: 'jti-1', type: 'access' }, JWT_SECRET, { expiresIn: '15m' });
}

const mockDb = db as unknown as jest.Mock;
const mockGetRedisClient = getRedisClient as jest.Mock;

beforeEach(() => {
  mockGetRedisClient.mockResolvedValue({ get: jest.fn().mockResolvedValue(null) });
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('auth guard on /api/v1/defects', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/defects');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/defects', () => {
  it('creates a defect (JSON body, no photos) for a technician', async () => {
    const created = {
      id: DEFECT_ID,
      organization_id: ORG_ID,
      asset_id: ASSET_ID,
      title: 'Battery not holding charge',
      severity: 'high',
      status: 'open',
      photo_urls: [],
      severityDisplay: { code: 'high', color: '#f97316' },
    };
    jest.spyOn(defectService, 'createDefect').mockResolvedValue(created as any);

    const res = await request(app)
      .post('/api/v1/defects')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .field('asset_id', ASSET_ID)
      .field('title', 'Battery not holding charge')
      .field('severity', 'high');

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
    expect(defectService.createDefect).toHaveBeenCalledWith(
      ORG_ID,
      USER_ID,
      expect.objectContaining({ asset_id: ASSET_ID, title: 'Battery not holding charge', severity: 'high' })
    );
  });

  it('uploads attached photo files and passes their buffers to the service', async () => {
    jest.spyOn(defectService, 'createDefect').mockResolvedValue({ id: DEFECT_ID, photo_urls: ['url1'] } as any);

    const res = await request(app)
      .post('/api/v1/defects')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .field('asset_id', ASSET_ID)
      .field('title', 'Cracked propeller')
      .field('severity', 'critical')
      .attach('photos', Buffer.from('fake-image-bytes'), { filename: 'photo1.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    const call = (defectService.createDefect as jest.Mock).mock.calls[0];
    expect(call[2].photos).toHaveLength(1);
    expect(call[2].photos[0]).toMatchObject({ originalname: 'photo1.jpg', mimetype: 'image/jpeg' });
  });

  it('rejects a non-image file upload with 400', async () => {
    const spy = jest.spyOn(defectService, 'createDefect');

    const res = await request(app)
      .post('/api/v1/defects')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .field('asset_id', ASSET_ID)
      .field('title', 'Cracked propeller')
      .field('severity', 'critical')
      .attach('photos', Buffer.from('not-an-image'), { filename: 'notes.txt', contentType: 'text/plain' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a viewer role with 403', async () => {
    const spy = jest.spyOn(defectService, 'createDefect');

    const res = await request(app)
      .post('/api/v1/defects')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`)
      .field('asset_id', ASSET_ID)
      .field('title', 'Cracked propeller')
      .field('severity', 'critical');

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects invalid input (bad severity) with 400', async () => {
    const spy = jest.spyOn(defectService, 'createDefect');

    const res = await request(app)
      .post('/api/v1/defects')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .field('asset_id', ASSET_ID)
      .field('title', 'Cracked propeller')
      .field('severity', 'apocalyptic');

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('maps a service-thrown 404 (asset not found) to the HTTP response', async () => {
    jest.spyOn(defectService, 'createDefect').mockImplementation(() => {
      throw new AppError('Asset not found', 404);
    });

    const res = await request(app)
      .post('/api/v1/defects')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .field('asset_id', ASSET_ID)
      .field('title', 'Cracked propeller')
      .field('severity', 'critical');

    expect(res.status).toBe(404);
  });

  it('maps a service-thrown 502 (S3 upload failure) to the HTTP response', async () => {
    jest.spyOn(defectService, 'createDefect').mockImplementation(() => {
      throw new AppError('Failed to upload defect photos', 502);
    });

    const res = await request(app)
      .post('/api/v1/defects')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .field('asset_id', ASSET_ID)
      .field('title', 'Cracked propeller')
      .field('severity', 'critical')
      .attach('photos', Buffer.from('fake-image-bytes'), { filename: 'photo1.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(502);
  });
});

describe('GET /api/v1/defects', () => {
  it('lists defects with pagination for any authenticated role', async () => {
    const listResult = {
      data: [{ id: DEFECT_ID, title: 'Battery not holding charge', severity: 'high', status: 'open' }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    };
    jest.spyOn(defectService, 'getDefects').mockResolvedValue(listResult as any);

    const res = await request(app)
      .get('/api/v1/defects?status=open&severity=high')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(listResult);
    expect(defectService.getDefects).toHaveBeenCalledWith(
      ORG_ID,
      expect.objectContaining({ status: 'open', severity: 'high', page: 1, limit: 20 })
    );
  });

  it('rejects an out-of-range limit with 400', async () => {
    const res = await request(app)
      .get('/api/v1/defects?limit=500')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/defects/:id', () => {
  it('returns a single defect with asset, reporter, and audit trail', async () => {
    const defect = { id: DEFECT_ID, asset: {}, reporter: {}, auditTrail: [] };
    jest.spyOn(defectService, 'getDefectById').mockResolvedValue(defect as any);

    const res = await request(app)
      .get(`/api/v1/defects/${DEFECT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(defect);
  });

  it('returns 404 when the service reports the defect missing', async () => {
    jest.spyOn(defectService, 'getDefectById').mockImplementation(() => {
      throw new AppError('Defect not found', 404);
    });

    const res = await request(app)
      .get(`/api/v1/defects/${DEFECT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(404);
  });

  it('rejects a non-uuid id with 400', async () => {
    const res = await request(app)
      .get('/api/v1/defects/not-a-uuid')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/v1/defects/:id', () => {
  it('updates status for a technician role', async () => {
    const updated = { id: DEFECT_ID, status: 'closed' };
    jest.spyOn(defectService, 'updateDefect').mockResolvedValue(updated as any);

    const res = await request(app)
      .patch(`/api/v1/defects/${DEFECT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ status: 'closed', initial_diagnosis: 'Cell degradation' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('rejects an illegal status transition mapped from the service as 400', async () => {
    jest.spyOn(defectService, 'updateDefect').mockImplementation(() => {
      throw new AppError('Cannot transition defect from "closed" to "open"', 400);
    });

    const res = await request(app)
      .patch(`/api/v1/defects/${DEFECT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ status: 'open' });

    expect(res.status).toBe(400);
  });

  it('rejects an empty update body with 400', async () => {
    const res = await request(app)
      .patch(`/api/v1/defects/${DEFECT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it('rejects a viewer role with 403', async () => {
    const spy = jest.spyOn(defectService, 'updateDefect');

    const res = await request(app)
      .patch(`/api/v1/defects/${DEFECT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`)
      .send({ status: 'closed' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/defects/:id/case', () => {
  it('links a defect to a case for a supervisor role', async () => {
    const linked = { id: DEFECT_ID, case: { id: CASE_ID, defect_id: DEFECT_ID } };
    jest.spyOn(defectService, 'linkDefectToCase').mockResolvedValue(linked as any);

    const res = await request(app)
      .post(`/api/v1/defects/${DEFECT_ID}/case`)
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ case_id: CASE_ID });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(linked);
    expect(defectService.linkDefectToCase).toHaveBeenCalledWith(ORG_ID, USER_ID, DEFECT_ID, CASE_ID);
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(defectService, 'linkDefectToCase');

    const res = await request(app)
      .post(`/api/v1/defects/${DEFECT_ID}/case`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ case_id: CASE_ID });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a missing case_id with 400', async () => {
    const res = await request(app)
      .post(`/api/v1/defects/${DEFECT_ID}/case`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it('maps a service-thrown 404 (case not found) to the HTTP response', async () => {
    jest.spyOn(defectService, 'linkDefectToCase').mockImplementation(() => {
      throw new AppError('Case not found', 404);
    });

    const res = await request(app)
      .post(`/api/v1/defects/${DEFECT_ID}/case`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ case_id: CASE_ID });

    expect(res.status).toBe(404);
  });
});
