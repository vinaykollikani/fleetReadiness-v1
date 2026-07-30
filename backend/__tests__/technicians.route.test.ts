import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../src/config/database');
jest.mock('../src/config/redis');

import app from '../src/app';
import { getRedisClient } from '../src/config/redis';
import * as technicianService from '../src/services/technician.service';
import { AppError } from '../src/middleware/errorHandler';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const TECH_ID = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d';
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

describe('auth guard on /api/v1/technicians', () => {
  it('rejects requests without a bearer token', async () => {
    const res = await request(app).get('/api/v1/technicians');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/technicians', () => {
  it('creates a technician for a manager role', async () => {
    const created = { id: TECH_ID, user_id: TARGET_USER_ID, status: 'available' };
    jest.spyOn(technicianService, 'createTechnician').mockResolvedValue(created as never);

    const res = await request(app)
      .post('/api/v1/technicians')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ user_id: TARGET_USER_ID, employee_code: 'TECH-011' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(created);
    expect(technicianService.createTechnician).toHaveBeenCalledWith(
      ORG_ID,
      USER_ID,
      expect.objectContaining({ user_id: TARGET_USER_ID, employee_code: 'TECH-011' })
    );
  });

  it('rejects a missing user_id with 400', async () => {
    const spy = jest.spyOn(technicianService, 'createTechnician');

    const res = await request(app)
      .post('/api/v1/technicians')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ employee_code: 'TECH-011' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('maps a service-thrown duplicate (409) to the HTTP response', async () => {
    jest.spyOn(technicianService, 'createTechnician').mockImplementation(() => {
      throw new AppError('This user already has a technician profile in the organization', 409);
    });

    const res = await request(app)
      .post('/api/v1/technicians')
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ user_id: TARGET_USER_ID });

    expect(res.status).toBe(409);
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(technicianService, 'createTechnician');

    const res = await request(app)
      .post('/api/v1/technicians')
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ user_id: TARGET_USER_ID });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/technicians', () => {
  it('lists technicians for any authenticated role', async () => {
    const listResult = { data: [{ id: TECH_ID, name: 'Alex Kim' }], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } };
    jest.spyOn(technicianService, 'getTechnicians').mockResolvedValue(listResult as never);

    const res = await request(app)
      .get('/api/v1/technicians?status=available')
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(listResult);
  });
});

describe('GET /api/v1/technicians/:id', () => {
  it('returns a full technician profile', async () => {
    const profile = { id: TECH_ID, user: { name: 'Alex Kim' }, skills: [], performance: {} };
    jest.spyOn(technicianService, 'getTechnicianById').mockResolvedValue(profile as never);

    const res = await request(app)
      .get(`/api/v1/technicians/${TECH_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(profile);
  });

  it('returns 404 when the technician is missing or belongs to another org', async () => {
    jest.spyOn(technicianService, 'getTechnicianById').mockImplementation(() => {
      throw new AppError('Technician not found', 404);
    });

    const res = await request(app)
      .get(`/api/v1/technicians/${TECH_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/v1/technicians/:id', () => {
  it('updates status for a manager role', async () => {
    const updated = { id: TECH_ID, status: 'busy' };
    jest.spyOn(technicianService, 'updateTechnician').mockResolvedValue(updated as never);

    const res = await request(app)
      .patch(`/api/v1/technicians/${TECH_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`)
      .send({ status: 'busy' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(updated);
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(technicianService, 'updateTechnician');

    const res = await request(app)
      .patch(`/api/v1/technicians/${TECH_ID}`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`)
      .send({ status: 'busy' });

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/technicians/:id/skills', () => {
  it('upserts a skill for a manager role', async () => {
    const skill = { id: 'skill-1', technician_id: TECH_ID, skill_name: 'welding', proficiency: 'intermediate' };
    jest.spyOn(technicianService, 'upsertSkill').mockResolvedValue(skill as never);

    const res = await request(app)
      .post(`/api/v1/technicians/${TECH_ID}/skills`)
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`)
      .send({ skill_name: 'welding', proficiency: 'intermediate' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(skill);
  });

  it('rejects a missing proficiency with 400', async () => {
    const spy = jest.spyOn(technicianService, 'upsertSkill');

    const res = await request(app)
      .post(`/api/v1/technicians/${TECH_ID}/skills`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`)
      .send({ skill_name: 'welding' });

    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/technicians/available', () => {
  it('requires skill_name with 400 when omitted', async () => {
    const res = await request(app)
      .get('/api/v1/technicians/available')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`);

    expect(res.status).toBe(400);
  });

  it('returns matching technicians when skill_name is provided', async () => {
    const results = [{ id: TECH_ID, name: 'Alex Kim', status: 'available', current_workload: 1, matching_skill_proficiency: 'expert', total_completed: 12 }];
    jest.spyOn(technicianService, 'getAvailableTechnicians').mockResolvedValue(results);

    const res = await request(app)
      .get('/api/v1/technicians/available?skill_name=drone_repair')
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(results);
    expect(technicianService.getAvailableTechnicians).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG_ID, skillName: 'drone_repair' })
    );
  });
});

describe('DELETE /api/v1/technicians/:id/skills/:skill_name', () => {
  it('allows an admin to delete a skill', async () => {
    jest.spyOn(technicianService, 'deleteSkill').mockResolvedValue(undefined);

    const res = await request(app)
      .delete(`/api/v1/technicians/${TECH_ID}/skills/welding`)
      .set('Authorization', `Bearer ${signAccessToken(['admin'])}`);

    expect(res.status).toBe(204);
  });

  it('allows a maintenance_supervisor to delete a skill', async () => {
    jest.spyOn(technicianService, 'deleteSkill').mockResolvedValue(undefined);

    const res = await request(app)
      .delete(`/api/v1/technicians/${TECH_ID}/skills/welding`)
      .set('Authorization', `Bearer ${signAccessToken(['maintenance_supervisor'])}`);

    expect(res.status).toBe(204);
  });

  it('rejects a fleet_manager role with 403 (spec scopes this tighter than other manage endpoints)', async () => {
    const spy = jest.spyOn(technicianService, 'deleteSkill');

    const res = await request(app)
      .delete(`/api/v1/technicians/${TECH_ID}/skills/welding`)
      .set('Authorization', `Bearer ${signAccessToken(['fleet_manager'])}`);

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a technician role with 403', async () => {
    const spy = jest.spyOn(technicianService, 'deleteSkill');

    const res = await request(app)
      .delete(`/api/v1/technicians/${TECH_ID}/skills/welding`)
      .set('Authorization', `Bearer ${signAccessToken(['technician'])}`);

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/technicians/:id/performance', () => {
  it('defaults to period=all_time', async () => {
    const performance = { technician_id: TECH_ID, period: 'all_time', total_completed: 5 };
    jest.spyOn(technicianService, 'getPerformance').mockResolvedValue(performance as never);

    const res = await request(app)
      .get(`/api/v1/technicians/${TECH_ID}/performance`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(technicianService.getPerformance).toHaveBeenCalledWith(ORG_ID, TECH_ID, 'all_time');
  });

  it('passes through period=last_30_days', async () => {
    const performance = { technician_id: TECH_ID, period: 'last_30_days', total_completed: 2 };
    jest.spyOn(technicianService, 'getPerformance').mockResolvedValue(performance as never);

    const res = await request(app)
      .get(`/api/v1/technicians/${TECH_ID}/performance?period=last_30_days`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(200);
    expect(technicianService.getPerformance).toHaveBeenCalledWith(ORG_ID, TECH_ID, 'last_30_days');
  });

  it('rejects an invalid period value with 400', async () => {
    const res = await request(app)
      .get(`/api/v1/technicians/${TECH_ID}/performance?period=last_week`)
      .set('Authorization', `Bearer ${signAccessToken(['viewer'])}`);

    expect(res.status).toBe(400);
  });
});
