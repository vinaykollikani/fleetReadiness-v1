jest.mock('../src/config/database');

import db from '../src/config/database';
import * as technicianService from '../src/services/technician.service';

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const ACTOR_ID = 'actor-1';
const USER_ID = 'user-1';
const TECH_ID = 'tech-1';

const BASE_USER = { id: USER_ID, organization_id: ORG_ID, first_name: 'Alex', last_name: 'Kim', email: 'alex@acmefleet.test' };

const BASE_TECHNICIAN = {
  id: TECH_ID,
  organization_id: ORG_ID,
  user_id: USER_ID,
  location_id: null,
  employee_code: 'TECH-001',
  status: 'available',
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = [
    'where',
    'andWhere',
    'whereNull',
    'whereNotNull',
    'whereIn',
    'whereNotIn',
    'whereRaw',
    'whereExists',
    'whereILike',
    'orWhereILike',
    'orWhereIn',
    'orderBy',
    'orderByRaw',
    'limit',
    'offset',
    'select',
    'groupBy',
    'join',
  ];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.count = jest.fn(() => builder);
  builder.avg = jest.fn(() => builder);
  builder.insert = jest.fn(() => builder);
  builder.update = jest.fn(() => builder);
  builder.del = jest.fn(() => Promise.resolve(1));
  builder.onConflict = jest.fn(() => builder);
  builder.merge = jest.fn(() => builder);
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
  builder.returning = jest.fn(() => Promise.resolve(result));
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const mockDb = db as unknown as jest.Mock;

function mockTables(map: Record<string, () => unknown>) {
  mockDb.mockImplementation((table: string) => {
    const builder = map[table];
    if (!builder) throw new Error(`Unexpected table in test: ${table}`);
    return builder();
  });
}

afterEach(() => {
  jest.clearAllMocks();
  mockDb.mockReset();
});

describe('createTechnician', () => {
  it('rejects when the user does not belong to the organization', async () => {
    mockTables({ users: () => queryBuilder(undefined) });

    await expect(technicianService.createTechnician(ORG_ID, ACTOR_ID, { user_id: USER_ID })).rejects.toMatchObject({ statusCode: 404 });
  });

  it('rejects when the user already has a technician profile (duplicate)', async () => {
    mockTables({ users: () => queryBuilder(BASE_USER), technicians: () => queryBuilder(BASE_TECHNICIAN) });

    await expect(technicianService.createTechnician(ORG_ID, ACTOR_ID, { user_id: USER_ID })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('creates a technician with status "available"', async () => {
    const techniciansBuilder = queryBuilder(undefined);
    techniciansBuilder.returning = jest.fn(() => Promise.resolve([BASE_TECHNICIAN]));
    mockTables({ users: () => queryBuilder(BASE_USER), technicians: () => techniciansBuilder, audit_log: () => queryBuilder([]) });

    const result = await technicianService.createTechnician(ORG_ID, ACTOR_ID, { user_id: USER_ID, employee_code: 'TECH-001' });

    expect(techniciansBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ status: 'available', user_id: USER_ID }));
    expect(result.status).toBe('available');
  });
});

describe('getTechnicians', () => {
  it('applies status, location, and available filters', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await technicianService.getTechnicians(ORG_ID, { status: 'available', locationId: 'loc-1', available: true });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ status: 'available' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ location_id: 'loc-1' });
  });

  it('applies a skill_name filter as a subquery', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    // Each applyTechnicianFilters() call constructs a technician_skills subquery
    // argument, which itself consumes one db() call even though its result is never
    // directly awaited (it's passed as a whereIn() argument, not resolved standalone).
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => queryBuilder([]))
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => queryBuilder([]));

    await technicianService.getTechnicians(ORG_ID, { skillName: 'drone_repair' });

    expect(countBuilder.whereIn).toHaveBeenCalledWith('id', expect.anything());
  });

  it('attaches joined skills, name, and current_workload for each row', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([BASE_TECHNICIAN]);
    const usersBuilder = queryBuilder([BASE_USER]);
    const skillsBuilder = queryBuilder([{ technician_id: TECH_ID, skill_name: 'drone_repair' }]);
    const workloadBuilder = queryBuilder([{ technician_id: TECH_ID, count: '2' }]);
    mockDb
      .mockImplementationOnce(() => countBuilder)
      .mockImplementationOnce(() => dataBuilder)
      .mockImplementationOnce(() => usersBuilder)
      .mockImplementationOnce(() => skillsBuilder)
      .mockImplementationOnce(() => workloadBuilder);

    const result = await technicianService.getTechnicians(ORG_ID, {});

    expect(result.data[0].name).toBe('Alex Kim');
    expect(result.data[0].skills).toEqual(['drone_repair']);
    expect(result.data[0].current_workload).toBe(2);
  });
});

describe('getTechnicianById (multi-tenant isolation)', () => {
  it('returns 404 when the technician belongs to a different organization', async () => {
    mockTables({ technicians: () => queryBuilder(undefined) });

    await expect(technicianService.getTechnicianById(OTHER_ORG_ID, TECH_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('returns full profile with user, skills, availability, and performance', async () => {
    const skills = [
      { skill_name: 'drone_repair', proficiency: 'expert', certification_expires_at: null },
      { skill_name: 'welding', proficiency: 'novice', certification_expires_at: new Date(Date.now() + 10 * 24 * 3600 * 1000) },
    ];
    mockTables({
      technicians: () => queryBuilder(BASE_TECHNICIAN),
      users: () => queryBuilder(BASE_USER),
      technician_skills: () => queryBuilder(skills),
      technician_availability: () => queryBuilder([{ id: 'avail-1', day_of_week: 1, start_time: '09:00', end_time: '17:00' }]),
      work_orders: () => queryBuilder([]),
    });

    const result = await technicianService.getTechnicianById(ORG_ID, TECH_ID);

    expect(result.user).toMatchObject({ name: 'Alex Kim' });
    expect(result.skills).toEqual(skills);
    expect(result.availability).toHaveLength(1);
    expect(result.performance).toBeDefined();
    expect(result.expiringCertifications).toHaveLength(1);
    expect(result.expiringCertifications[0].skill_name).toBe('welding');
  });
});

describe('updateTechnician', () => {
  it('updates status and writes an audit_log entry', async () => {
    const updated = { ...BASE_TECHNICIAN, status: 'on_leave' };
    const techniciansBuilder = queryBuilder(BASE_TECHNICIAN);
    techniciansBuilder.returning = jest.fn(() => Promise.resolve([updated]));
    const auditBuilder = queryBuilder([]);
    mockTables({ technicians: () => techniciansBuilder, audit_log: () => auditBuilder });

    const result = await technicianService.updateTechnician(ORG_ID, ACTOR_ID, TECH_ID, { status: 'on_leave' });

    expect(result.status).toBe('on_leave');
    expect(auditBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ action: 'technician_updated' }));
  });

  it('throws 404 when the technician does not exist in the organization', async () => {
    mockTables({ technicians: () => queryBuilder(undefined) });

    await expect(technicianService.updateTechnician(OTHER_ORG_ID, ACTOR_ID, TECH_ID, { status: 'busy' })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('upsertSkill', () => {
  it('inserts a new skill via onConflict().merge()', async () => {
    const created = { id: 'skill-1', technician_id: TECH_ID, skill_name: 'welding', proficiency: 'intermediate' };
    const skillsBuilder = queryBuilder(undefined);
    skillsBuilder.returning = jest.fn(() => Promise.resolve([created]));
    mockTables({ technicians: () => queryBuilder(BASE_TECHNICIAN), technician_skills: () => skillsBuilder, audit_log: () => queryBuilder([]) });

    const result = await technicianService.upsertSkill(ORG_ID, ACTOR_ID, TECH_ID, { skill_name: 'welding', proficiency: 'intermediate' });

    expect(skillsBuilder.onConflict).toHaveBeenCalledWith(['technician_id', 'skill_name']);
    expect(skillsBuilder.merge).toHaveBeenCalled();
    expect(result.skill_name).toBe('welding');
  });

  it('throws 404 when the technician does not exist in the organization', async () => {
    mockTables({ technicians: () => queryBuilder(undefined) });

    await expect(
      technicianService.upsertSkill(ORG_ID, ACTOR_ID, 'missing', { skill_name: 'welding', proficiency: 'novice' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('deleteSkill', () => {
  it('removes the skill and writes an audit_log entry', async () => {
    const existingSkill = { id: 'skill-1', technician_id: TECH_ID, skill_name: 'welding' };
    const skillsBuilder = queryBuilder(existingSkill);
    const auditBuilder = queryBuilder([]);
    mockTables({ technicians: () => queryBuilder(BASE_TECHNICIAN), technician_skills: () => skillsBuilder, audit_log: () => auditBuilder });

    await technicianService.deleteSkill(ORG_ID, ACTOR_ID, TECH_ID, 'welding');

    expect(skillsBuilder.del).toHaveBeenCalled();
    expect(auditBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ action: 'technician_skill_removed' }));
  });

  it('throws 404 when the skill does not exist for this technician', async () => {
    mockTables({ technicians: () => queryBuilder(BASE_TECHNICIAN), technician_skills: () => queryBuilder(undefined) });

    await expect(technicianService.deleteSkill(ORG_ID, ACTOR_ID, TECH_ID, 'missing-skill')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('getPerformance', () => {
  it('calculates total_completed, avg_completion_hours, active_orders, and first_time_fix_rate', async () => {
    mockTables({ technicians: () => queryBuilder(BASE_TECHNICIAN) });
    mockDb
      .mockImplementationOnce(() => queryBuilder(BASE_TECHNICIAN)) // assertTechnicianInOrganization
      .mockImplementationOnce(() => queryBuilder({ count: '10' })) // total completed
      .mockImplementationOnce(() => queryBuilder({ avgHours: '3.5' })) // avg completion hours
      .mockImplementationOnce(() => queryBuilder({ count: '2' })) // active orders
      .mockImplementationOnce(() => queryBuilder({ count: '1' })) // reopened (1 of 10 reopened)
      .mockImplementationOnce(() => queryBuilder({ count: '3' })) // skills_count
      .mockImplementationOnce(() => queryBuilder([])); // expiring certifications

    const result = await technicianService.getPerformance(ORG_ID, TECH_ID, 'all_time');

    expect(result.total_completed).toBe(10);
    expect(result.avg_completion_hours).toBe(3.5);
    expect(result.active_orders).toBe(2);
    expect(result.first_time_fix_rate).toBe(90);
    expect(result.skills_count).toBe(3);
  });

  it('scopes completed-work-order queries to a cutoff date for last_90_days', async () => {
    const completedBuilder = queryBuilder({ count: '4' });
    mockDb
      .mockImplementationOnce(() => queryBuilder(BASE_TECHNICIAN))
      .mockImplementationOnce(() => completedBuilder)
      .mockImplementationOnce(() => queryBuilder({ avgHours: '2.1' }))
      .mockImplementationOnce(() => queryBuilder({ count: '1' }))
      .mockImplementationOnce(() => queryBuilder({ count: '0' }))
      .mockImplementationOnce(() => queryBuilder({ count: '3' }))
      .mockImplementationOnce(() => queryBuilder([]));

    const result = await technicianService.getPerformance(ORG_ID, TECH_ID, 'last_90_days');

    expect(result.period).toBe('last_90_days');
    expect(result.total_completed).toBe(4);
    expect(completedBuilder.andWhere).toHaveBeenCalledWith('completed_at', '>=', expect.any(Date));
  });

  it('returns expiring certifications within the next 30 days', async () => {
    const soon = new Date(Date.now() + 15 * 24 * 3600 * 1000);
    const farOut = new Date(Date.now() + 200 * 24 * 3600 * 1000);
    mockDb
      .mockImplementationOnce(() => queryBuilder(BASE_TECHNICIAN))
      .mockImplementationOnce(() => queryBuilder({ count: '0' }))
      .mockImplementationOnce(() => queryBuilder({ avgHours: null }))
      .mockImplementationOnce(() => queryBuilder({ count: '0' }))
      .mockImplementationOnce(() => queryBuilder({ count: '0' }))
      .mockImplementationOnce(() => queryBuilder({ count: '2' }))
      .mockImplementationOnce(() =>
        queryBuilder([
          { skill_name: 'drone_repair', certification_expires_at: soon },
          { skill_name: 'welding', certification_expires_at: farOut },
        ])
      );

    const result = await technicianService.getPerformance(ORG_ID, TECH_ID, 'all_time');

    expect(result.expiring_certifications).toHaveLength(1);
    expect(result.expiring_certifications[0].skill_name).toBe('drone_repair');
  });
});

describe('getAvailableTechnicians', () => {
  it('returns technicians with the matching skill, sorted available-first then by workload then experience', async () => {
    const busyTech = { id: 'tech-busy', organization_id: ORG_ID, user_id: 'user-busy', status: 'busy' };
    const availableTech = { id: 'tech-avail', organization_id: ORG_ID, user_id: 'user-avail', status: 'available' };
    mockDb
      .mockImplementationOnce(() => queryBuilder([busyTech, availableTech])) // base technicians query
      .mockImplementationOnce(() => queryBuilder([])) // technician_skills subquery arg (result unused directly)
      .mockImplementationOnce(() =>
        queryBuilder([
          { id: 'user-busy', first_name: 'Busy', last_name: 'Tech' },
          { id: 'user-avail', first_name: 'Avail', last_name: 'Tech' },
        ])
      )
      .mockImplementationOnce(() =>
        queryBuilder([
          { technician_id: 'tech-busy', proficiency: 'expert' },
          { technician_id: 'tech-avail', proficiency: 'intermediate' },
        ])
      )
      .mockImplementationOnce(() => queryBuilder([{ technician_id: 'tech-busy', count: '1' }]))
      .mockImplementationOnce(() => queryBuilder([{ technician_id: 'tech-busy', count: '20' }]));

    const result = await technicianService.getAvailableTechnicians({ organizationId: ORG_ID, skillName: 'drone_repair' });

    expect(result[0].id).toBe('tech-avail');
    expect(result[1].id).toBe('tech-busy');
  });

  it('excludes a busy technician at full capacity (>= 5 active work orders)', async () => {
    const overCapacityTech = { id: 'tech-full', organization_id: ORG_ID, user_id: 'user-full', status: 'busy' };
    mockDb
      .mockImplementationOnce(() => queryBuilder([overCapacityTech]))
      .mockImplementationOnce(() => queryBuilder([])) // technician_skills subquery arg (result unused directly)
      .mockImplementationOnce(() => queryBuilder([{ id: 'user-full', first_name: 'Full', last_name: 'Tech' }]))
      .mockImplementationOnce(() => queryBuilder([{ technician_id: 'tech-full', proficiency: 'expert' }]))
      .mockImplementationOnce(() => queryBuilder([{ technician_id: 'tech-full', count: '5' }]))
      .mockImplementationOnce(() => queryBuilder([]));

    const result = await technicianService.getAvailableTechnicians({ organizationId: ORG_ID, skillName: 'drone_repair' });

    expect(result).toEqual([]);
  });

  it('returns an empty array when no technician has the requested skill', async () => {
    mockTables({ technicians: () => queryBuilder([]), technician_skills: () => queryBuilder([]) });

    const result = await technicianService.getAvailableTechnicians({ organizationId: ORG_ID, skillName: 'nonexistent_skill' });

    expect(result).toEqual([]);
  });
});
