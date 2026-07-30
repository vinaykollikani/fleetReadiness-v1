export type TechnicianStatus = 'available' | 'busy' | 'on_leave' | 'inactive';
export type SkillProficiency = 'novice' | 'intermediate' | 'expert';
export type PerformancePeriod = 'all_time' | 'last_30_days' | 'last_90_days';

export interface Technician {
  id: string;
  organization_id: string;
  user_id: string;
  location_id: string | null;
  employee_code: string | null;
  status: TechnicianStatus;
  hire_date: Date | string | null;
  created_at: Date;
  updated_at: Date;
}

export interface TechnicianSkill {
  id: string;
  organization_id: string;
  technician_id: string;
  skill_name: string;
  proficiency: SkillProficiency;
  certification_issuer: string | null;
  certified_at: Date | string | null;
  certification_expires_at: Date | string | null;
  created_at: Date;
  updated_at: Date;
}

export interface TechnicianAvailabilitySlot {
  id: string;
  technician_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

export interface PerformanceMetrics {
  total_completed: number;
  avg_completion_hours: number | null;
  first_time_fix_rate: number;
  active_orders: number;
}

/** Required, not optional — a technician profile always wraps an existing user account. */
export interface CreateTechnicianInput {
  user_id: string;
  employee_code?: string;
  location_id?: string;
}

export interface UpdateTechnicianInput {
  status?: TechnicianStatus;
  location_id?: string;
  employee_code?: string;
}

export interface UpsertSkillInput {
  skill_name: string;
  proficiency: SkillProficiency;
  certification_issuer?: string;
  certified_at?: string;
  certification_expires_at?: string;
}

export interface ListTechniciansParams {
  organizationId: string;
  status?: TechnicianStatus;
  locationId?: string;
  skillName?: string;
  available?: boolean;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'status' | 'employee_code';
  sortOrder?: 'asc' | 'desc';
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AvailableTechnicianParams {
  organizationId: string;
  skillName: string;
  locationId?: string;
}

export interface AvailableTechnicianResult {
  id: string;
  name: string;
  status: TechnicianStatus;
  current_workload: number;
  matching_skill_proficiency: SkillProficiency;
  total_completed: number;
}
