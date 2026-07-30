import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as documentService from '../src/services/document.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const DOCUMENT_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';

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

describe('auth guard on /api/v1/documents', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/documents');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/documents', () => {
  it('uploads a valid PDF for a compliance_officer role', async () => {
    const created = { id: DOCUMENT_ID, title: 'Manual', version: '1.0' };
    jest.spyOn(documentService, 'createDocument').mockResolvedValue(created as never);

    const res = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${signAccessToken(['compliance_officer'])}`)
      .field('title', 'Manual')
      .field('document_type', 'manual')
      .field('version', '1.0')
      .attach('file', Buffer.from('%PDF-1.4 fake pdf bytes'), { filename: 'manual.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
    expect(documentService.createDocument).toHaveBeenCalledWith(
      ORG_ID,
      USER_ID,
      expect.objectContaining({ title: 'Manual', document_type: 'manual', version: '1.0' })
    );
  });

  it('rejects a wrong mime type with 400', async () => {
    const spy = jest.spyOn(documentService, 'createDocument');

    const res = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .field('title', 'Manual')
      .field('document_type', 'manual')
      .field('version', '1.0')
      .attach('file', Buffer.from('not a real doc'), { filename: 'manual.exe', contentType: 'application/x-msdownload' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects an oversized file with 400', async () => {
    const spy = jest.spyOn(documentService, 'createDocument');
    const oversized = Buffer.alloc(51 * 1024 * 1024);

    const res = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .field('title', 'Manual')
      .field('document_type', 'manual')
      .field('version', '1.0')
      .attach('file', oversized, { filename: 'manual.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(documentService, 'createDocument');

    const res = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .field('title', 'Manual')
      .field('document_type', 'manual')
      .field('version', '1.0')
      .attach('file', Buffer.from('%PDF-1.4'), { filename: 'manual.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/documents', () => {
  it('lists non-superseded documents by default for any authenticated role', async () => {
    const listResult = { data: [{ id: DOCUMENT_ID, title: 'Manual' }], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } };
    jest.spyOn(documentService, 'getDocuments').mockResolvedValue(listResult as never);

    const res = await request(app)
      .get('/api/v1/documents?document_type=manual')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(listResult);
    expect(documentService.getDocuments).toHaveBeenCalledWith(ORG_ID, expect.objectContaining({ documentType: 'manual', isSuperseded: false }));
  });
});

describe('GET /api/v1/documents?is_superseded=true', () => {
  it('passes is_superseded=true through to the service', async () => {
    const listResult = { data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
    jest.spyOn(documentService, 'getDocuments').mockResolvedValue(listResult as never);

    const res = await request(app)
      .get('/api/v1/documents?is_superseded=true')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(documentService.getDocuments).toHaveBeenCalledWith(ORG_ID, expect.objectContaining({ isSuperseded: true }));
  });
});

describe('POST /api/v1/documents (missing file)', () => {
  it('rejects a request with no attached file with 400', async () => {
    const spy = jest.spyOn(documentService, 'createDocument');

    const res = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .field('title', 'Manual')
      .field('document_type', 'manual')
      .field('version', '1.0');

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/documents/search', () => {
  it('rejects a missing q param with 400', async () => {
    const res = await request(app)
      .get('/api/v1/documents/search')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });

  it('returns flattened search results when q is provided', async () => {
    const results = [{ id: DOCUMENT_ID, title: 'Manual', document_type: 'manual', asset_type: 'drone', manufacturer: 'DJI', relevance_score: 0.5, file_url: 'https://s3.test/x' }];
    jest.spyOn(documentService, 'searchDocuments').mockResolvedValue(results);

    const res = await request(app)
      .get('/api/v1/documents/search?q=phantom')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(results);
  });
});

describe('GET /api/v1/documents/:id', () => {
  it('returns full document detail', async () => {
    const document = { id: DOCUMENT_ID, title: 'Manual', presignedUrl: 'https://s3.test/x', versionHistory: [] };
    jest.spyOn(documentService, 'getDocumentById').mockResolvedValue(document as never);

    const res = await request(app)
      .get(`/api/v1/documents/${DOCUMENT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(document);
  });

  it('returns 404 when the document is missing or belongs to another org', async () => {
    jest.spyOn(documentService, 'getDocumentById').mockImplementation(() => {
      throw new AppError('Document not found', 404);
    });

    const res = await request(app)
      .get(`/api/v1/documents/${DOCUMENT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(404);
  });
});

describe('GET /api/v1/documents/:id/download', () => {
  it('redirects (302) to the presigned S3 URL', async () => {
    jest.spyOn(documentService, 'getDocumentDownloadUrl').mockResolvedValue('https://s3.test/presigned-url');

    const res = await request(app)
      .get(`/api/v1/documents/${DOCUMENT_ID}/download`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('https://s3.test/presigned-url');
  });
});

describe('PATCH /api/v1/documents/:id', () => {
  it('allows an admin to update metadata', async () => {
    const updated = { id: DOCUMENT_ID, title: 'Updated title' };
    jest.spyOn(documentService, 'updateDocument').mockResolvedValue(updated as never);

    const res = await request(app)
      .patch(`/api/v1/documents/${DOCUMENT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ title: 'Updated title' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('rejects a technician role with 403 (role restriction: admin/supervisor only)', async () => {
    const spy = jest.spyOn(documentService, 'updateDocument');

    const res = await request(app)
      .patch(`/api/v1/documents/${DOCUMENT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ title: 'Updated title' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a fleet_manager role with 403 (spec scopes this to admin/supervisor only)', async () => {
    const spy = jest.spyOn(documentService, 'updateDocument');

    const res = await request(app)
      .patch(`/api/v1/documents/${DOCUMENT_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ title: 'Updated title' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});
