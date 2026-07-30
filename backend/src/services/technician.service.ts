import { Knex } from 'knex';
import db from '../config/database';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import {
  AvailableTechnicianParams,
  AvailableTechnicianResult,
  CreateTechnicianInput,
  ListTechniciansParams,
  Pagination,
  PerformanceMetrics,
  PerformancePeriod,
  Technician,
  UpdateTechnicianInput,
  UpsertSkillInput,
} from '../types/technician';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'technician.service' });

const ALLOWED_SORT_FIELDS = ['created_at', 'status', 'employee_code'] as const;
type TechnicianSortField = (typeof ALLOWED_SORT_FIELDS)[number];

const PERIOD_DAYS: Record<PerformancePeriod, number | null> = {
  all_time: null,
  last_30_days: 30,
  last_90_days: 90,
};

function periodCutoff(period: PerformancePeriod): Date | null {
  const days = PERIOD_DAYS[period];
  return days == null ? null : new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function assertUserInOrganization(organizationId: string, userId: string) {
  const user = await db('users').where({ organization_id: organizationId, id: userId }).first();
  if (!user) {
    throw new AppError('User not found', 404);
  }
  return user;
}

/** Throws 404 if the technician doesn't belong to the org; returns the row otherwise. */
async function assertTechnicianInOrganization(organizationId: string, technicianId: string): Promise<Technician> {
  const technician = await db('technicians').where({ organization_id: organizationId, id: technicianId }).first();
  if (!technician) {
    throw new AppError('Technician not found', 404);
  }
  return technician;
}

function attachName<T extends { first_name: string; last_name: string }>(user: T): T & { name: string } {
  return { ...user, name: `${user.first_name} ${user.last_name}` };
}

export async function createTechnician(organizationId: string, actorUserId: string, input: CreateTechnicianInput): Promise<Technician> {
  await assertUserInOrganization(organizationId, input.user_id);

  const existing = await db('technicians').where({ organization_id: organizationId, user_id: input.user_id }).first();
  if (existing) {
    throw new AppError('This user already has a technician profile in the organization', 409);
  }

  const [created] = await db('technicians')
    .insert({
      organization_id: organizationId,
      user_id: input.user_id,
      employee_code: input.employee_code ?? null,
      location_id: input.location_id ?? null,
      status: 'available',
    })
    .returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'technician',
    ip_address: getClientIp() ?? null,
    entity_id: created.id,
    action: 'technician_created',
    before_state: null,
    after_state: created,
  });

  log.info({ technicianId: created.id, organizationId, userId: input.user_id }, 'Technician created');

  return created;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applySort(query: any, sortBy: TechnicianSortField, sortOrder: 'asc' | 'desc') {
  return query.orderBy(sortBy, sortOrder);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyTechnicianFilters(query: any, params: ListTechniciansParams) {
  query = query.where({ organization_id: params.organizationId });

  if (params.status) query = query.andWhere({ status: params.status });
  if (params.locationId) query = query.andWhere({ location_id: params.locationId });
  if (params.available) query = query.andWhere({ status: 'available' });
  if (params.skillName) {
    query = query.whereIn(
      'id',
      db('technician_skills').where({ organization_id: params.organizationId }).whereILike('skill_name', `%${params.skillName}%`).select('technician_id')
    );
  }
  if (params.search) {
    const term = `%${params.search}%`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query = query.andWhere((builder: any) => {
      builder.whereILike('employee_code', term).orWhereIn(
        'user_id',
        db('users')
          .where({ organization_id: params.organizationId })
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .andWhere((userBuilder: any) => {
            userBuilder.whereILike('first_name', term).orWhereILike('last_name', term).orWhereILike('email', term);
          })
          .select('id')
      );
    });
  }

  return query;
}

export async function getTechnicians(organizationId: string, filters: Omit<ListTechniciansParams, 'organizationId'> = {}) {
  const params: ListTechniciansParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
  const sortOrder = params.sortOrder === 'desc' ? 'desc' : 'asc';
  const sortBy: TechnicianSortField = ALLOWED_SORT_FIELDS.includes(params.sortBy as TechnicianSortField)
    ? (params.sortBy as TechnicianSortField)
    : 'created_at';

  const countRow = await applyTechnicianFilters(db('technicians'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applySort(applyTechnicianFilters(db('technicians'), params), sortBy, sortOrder)
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const technicianIds = rows.map((row: any) => row.id) as string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userIds = [...new Set(rows.map((row: any) => row.user_id))] as string[];

  const [users, skillRows, workloadRows] = technicianIds.length
    ? await Promise.all([
        db('users').whereIn('id', userIds).select('id', 'first_name', 'last_name', 'email'),
        db('technician_skills').whereIn('technician_id', technicianIds).select('technician_id', 'skill_name'),
        db('work_orders')
          .whereIn('technician_id', technicianIds)
          .whereNotIn('status', ['completed'])
          .groupBy('technician_id')
          .select('technician_id')
          .count({ count: '*' }),
      ])
    : [[], [], []];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const usersById = new Map(users.map((user: any) => [user.id, user]));
  const skillsByTechnician = new Map<string, string[]>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  skillRows.forEach((row: any) => {
    const list = skillsByTechnician.get(row.technician_id) ?? [];
    list.push(row.skill_name);
    skillsByTechnician.set(row.technician_id, list);
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const workloadByTechnician = new Map(workloadRows.map((row: any) => [row.technician_id, Number(row.count)]));

  const data = rows.map((row: Record<string, unknown>) => {
    const user = usersById.get(row.user_id as string);
    return {
      ...row,
      ...(user ? { name: `${user.first_name} ${user.last_name}`, email: user.email } : {}),
      skills: skillsByTechnician.get(row.id as string) ?? [],
      current_workload: workloadByTechnician.get(row.id as string) ?? 0,
    };
  });

  return { data, pagination };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function completedWorkOrdersQuery(technicianId: string, cutoff: Date | null): any {
  let query = db('work_orders').where({ technician_id: technicianId, status: 'completed' });
  if (cutoff) {
    query = query.andWhere('completed_at', '>=', cutoff);
  }
  return query;
}

async function calculatePerformanceMetrics(technicianId: string, cutoff: Date | null): Promise<PerformanceMetrics> {
  const [totalRow, avgRow, activeRow, reopenedRow] = await Promise.all([
    completedWorkOrdersQuery(technicianId, cutoff).count({ count: '*' }).first(),
    completedWorkOrdersQuery(technicianId, cutoff).avg({ avgHours: 'actual_hours' }).first(),
    db('work_orders').where({ technician_id: technicianId }).whereNotIn('status', ['completed', 'cancelled']).count({ count: '*' }).first(),
    // A work order's parent case being reopened (inspection -> open) after this technician
    // completed it indicates a failed first-time fix.
    completedWorkOrdersQuery(technicianId, cutoff)
      .whereExists(function whereReopened(this: Knex.QueryBuilder) {
        this.select(1)
          .from('audit_log')
          .whereRaw('audit_log.entity_type = ?', ['case'])
          .whereRaw('audit_log.entity_id = work_orders.maintenance_case_id')
          .whereRaw("audit_log.before_state->>'status' = ?", ['inspection'])
          .whereRaw("audit_log.after_state->>'status' = ?", ['open']);
      })
      .count({ count: '*' })
      .first(),
  ]);

  const totalCompleted = Number(totalRow?.count ?? 0);
  const reopenedCount = Number(reopenedRow?.count ?? 0);
  const firstTimeFixRate = totalCompleted === 0 ? 0 : Math.round(((totalCompleted - reopenedCount) / totalCompleted) * 10000) / 100;

  return {
    total_completed: totalCompleted,
    avg_completion_hours: avgRow?.avgHours != null ? Number(avgRow.avgHours) : null,
    first_time_fix_rate: firstTimeFixRate,
    active_orders: Number(activeRow?.count ?? 0),
  };
}

export async function getTechnicianById(organizationId: string, technicianId: string) {
  const technician = await assertTechnicianInOrganization(organizationId, technicianId);

  const [user, location, skills, availability, performance, currentAssignments] = await Promise.all([
    db('users').where({ id: technician.user_id }).select('id', 'first_name', 'last_name', 'email', 'phone').first(),
    technician.location_id ? db('locations').where({ id: technician.location_id }).select('id', 'name').first() : Promise.resolve(null),
    db('technician_skills').where({ technician_id: technicianId }).select('*'),
    db('technician_availability').where({ technician_id: technicianId }).whereNull('exception_date').select('id', 'day_of_week', 'start_time', 'end_time'),
    calculatePerformanceMetrics(technicianId, null),
    db('work_orders')
      .where({ technician_id: technicianId })
      .whereNotIn('work_orders.status', ['completed'])
      .join('maintenance_cases', 'maintenance_cases.id', 'work_orders.maintenance_case_id')
      .join('assets', 'assets.id', 'work_orders.asset_id')
      .select('work_orders.id', 'work_orders.status', 'maintenance_cases.case_number', 'assets.code as asset_code'),
  ]);

  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const expiringCertifications = skills.filter((skill: { certification_expires_at: string | Date | null }) => {
    if (!skill.certification_expires_at) return false;
    const expiry = new Date(skill.certification_expires_at);
    return expiry >= now && expiry <= in30Days;
  });

  return {
    ...technician,
    user: user ? attachName(user) : null,
    location: location ?? null,
    skills,
    availability,
    performance,
    currentAssignments,
    expiringCertifications,
  };
}

export async function updateTechnician(organizationId: string, actorUserId: string, technicianId: string, input: UpdateTechnicianInput): Promise<Technician> {
  const existing = await assertTechnicianInOrganization(organizationId, technicianId);

  const updatePayload: Record<string, unknown> = { updated_at: new Date() };
  if (input.status !== undefined) updatePayload.status = input.status;
  if (input.location_id !== undefined) updatePayload.location_id = input.location_id;
  if (input.employee_code !== undefined) updatePayload.employee_code = input.employee_code;

  const [updated] = await db('technicians').where({ id: technicianId }).update(updatePayload).returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'technician',
    ip_address: getClientIp() ?? null,
    entity_id: technicianId,
    action: 'technician_updated',
    before_state: existing,
    after_state: updated,
  });

  log.info({ technicianId, organizationId }, 'Technician updated');

  return updated;
}

export async function upsertSkill(organizationId: string, actorUserId: string, technicianId: string, input: UpsertSkillInput) {
  await assertTechnicianInOrganization(organizationId, technicianId);

  const [skill] = await db('technician_skills')
    .insert({
      organization_id: organizationId,
      technician_id: technicianId,
      skill_name: input.skill_name,
      proficiency: input.proficiency,
      certification_issuer: input.certification_issuer ?? null,
      certified_at: input.certified_at ?? null,
      certification_expires_at: input.certification_expires_at ?? null,
      updated_at: new Date(),
    })
    .onConflict(['technician_id', 'skill_name'])
    .merge()
    .returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'technician',
    ip_address: getClientIp() ?? null,
    entity_id: technicianId,
    action: 'technician_skill_upserted',
    before_state: null,
    after_state: skill,
  });

  log.info({ technicianId, organizationId, skillName: input.skill_name }, 'Technician skill upserted');

  return skill;
}

export async function deleteSkill(organizationId: string, actorUserId: string, technicianId: string, skillName: string): Promise<void> {
  await assertTechnicianInOrganization(organizationId, technicianId);

  const existing = await db('technician_skills').where({ technician_id: technicianId, skill_name: skillName }).first();
  if (!existing) {
    throw new AppError('Skill not found for this technician', 404);
  }

  await db('technician_skills').where({ technician_id: technicianId, skill_name: skillName }).del();

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'technician',
    ip_address: getClientIp() ?? null,
    entity_id: technicianId,
    action: 'technician_skill_removed',
    before_state: existing,
    after_state: null,
  });

  log.info({ technicianId, organizationId, skillName }, 'Technician skill removed');
}

export async function getPerformance(organizationId: string, technicianId: string, period: PerformancePeriod) {
  await assertTechnicianInOrganization(organizationId, technicianId);

  const cutoff = periodCutoff(period);
  const [metrics, skillsCountRow, skills] = await Promise.all([
    calculatePerformanceMetrics(technicianId, cutoff),
    db('technician_skills').where({ technician_id: technicianId }).count({ count: '*' }).first(),
    db('technician_skills').where({ technician_id: technicianId }).whereNotNull('certification_expires_at').select('skill_name', 'certification_expires_at'),
  ]);

  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const expiringCertifications = skills
    .filter((skill: { certification_expires_at: string | Date }) => {
      const expiry = new Date(skill.certification_expires_at);
      return expiry >= now && expiry <= in30Days;
    })
    .map((skill: { skill_name: string; certification_expires_at: string | Date }) => ({
      skill_name: skill.skill_name,
      expiry_date: skill.certification_expires_at,
      days_remaining: Math.ceil((new Date(skill.certification_expires_at).getTime() - now.getTime()) / (24 * 60 * 60 * 1000)),
    }));

  return {
    technician_id: technicianId,
    period,
    ...metrics,
    skills_count: Number(skillsCountRow?.count ?? 0),
    expiring_certifications: expiringCertifications,
  };
}

export async function getAvailableTechnicians(params: AvailableTechnicianParams): Promise<AvailableTechnicianResult[]> {
  const { organizationId, skillName, locationId } = params;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query: any = db('technicians')
    .where({ organization_id: organizationId })
    .whereIn(
      'id',
      db('technician_skills').where({ organization_id: organizationId }).whereILike('skill_name', skillName).select('technician_id')
    );
  if (locationId) {
    query = query.andWhere({ location_id: locationId });
  }

  const technicians = await query;
  if (technicians.length === 0) {
    return [];
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const technicianIds = technicians.map((t: any) => t.id) as string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userIds = [...new Set(technicians.map((t: any) => t.user_id))] as string[];

  const [users, skillMatches, activeCounts, completedCounts] = await Promise.all([
    db('users').whereIn('id', userIds).select('id', 'first_name', 'last_name'),
    db('technician_skills').whereIn('technician_id', technicianIds).whereILike('skill_name', skillName).select('technician_id', 'proficiency'),
    db('work_orders').whereIn('technician_id', technicianIds).whereNotIn('status', ['completed']).groupBy('technician_id').select('technician_id').count({ count: '*' }),
    db('work_orders').whereIn('technician_id', technicianIds).where({ status: 'completed' }).groupBy('technician_id').select('technician_id').count({ count: '*' }),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const usersById = new Map(users.map((u: any) => [u.id, u]));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const proficiencyByTechnician = new Map(skillMatches.map((row: any) => [row.technician_id, row.proficiency]));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeByTechnician = new Map(activeCounts.map((row: any) => [row.technician_id, Number(row.count)]));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const completedByTechnician = new Map(completedCounts.map((row: any) => [row.technician_id, Number(row.count)]));

  const MAX_CAPACITY = 5;

  const results: AvailableTechnicianResult[] = technicians
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((technician: any) => {
      const user = usersById.get(technician.user_id);
      const currentWorkload = activeByTechnician.get(technician.id) ?? 0;
      return {
        id: technician.id,
        name: user ? `${user.first_name} ${user.last_name}` : 'Unknown',
        status: technician.status,
        current_workload: currentWorkload,
        matching_skill_proficiency: proficiencyByTechnician.get(technician.id),
        total_completed: completedByTechnician.get(technician.id) ?? 0,
      };
    })
    .filter((t: { status: string; current_workload: number }) => t.status === 'available' || t.current_workload < MAX_CAPACITY);

  results.sort((a, b) => {
    if ((a.status === 'available') !== (b.status === 'available')) {
      return a.status === 'available' ? -1 : 1;
    }
    if (a.current_workload !== b.current_workload) {
      return a.current_workload - b.current_workload;
    }
    return b.total_completed - a.total_completed;
  });

  return results;
}
