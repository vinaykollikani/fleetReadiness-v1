export type TechnicianStatus = 'available' | 'busy' | 'on_leave' | 'inactive';
export type SkillProficiency = 'novice' | 'intermediate' | 'expert';
export type PerformancePeriod = 'all_time' | 'last_30_days' | 'last_90_days';

export interface AvailableTechnician {
  id: string;
  name: string;
  status: TechnicianStatus;
  current_workload: number;
  matching_skill_proficiency?: SkillProficiency;
  total_completed: number;
}

/** A row from the general GET /technicians list (used when a case has no required
 * skill to search by, so the skill-matching /available endpoint doesn't apply). */
export interface TechnicianListItem {
  id: string;
  employee_code: string | null;
  status: TechnicianStatus;
  location_id: string | null;
  user_id: string;
  name?: string;
  email?: string;
  current_workload: number;
  skills: string[];
  created_at: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TechnicianListResponse {
  data: TechnicianListItem[];
  pagination: Pagination;
}

export interface TechnicianListFilters {
  page?: number;
  limit?: number;
  status?: TechnicianStatus;
  location_id?: string;
  skill_name?: string;
  available?: boolean;
  search?: string;
  sortBy?: 'created_at' | 'status' | 'employee_code';
  sortOrder?: 'asc' | 'desc';
}

export interface TechnicianSkill {
  id: string;
  technician_id: string;
  skill_name: string;
  proficiency: SkillProficiency;
  certification_issuer: string | null;
  certified_at: string | null;
  certification_expires_at: string | null;
}

export interface TechnicianPerformanceMetrics {
  total_completed: number;
  avg_completion_hours: number | null;
  first_time_fix_rate: number;
  active_orders: number;
}

export interface TechnicianCurrentAssignment {
  id: string;
  status: string;
  case_number: string;
  asset_code: string;
}

export interface TechnicianExpiringCertification {
  skill_name: string;
  certification_expires_at: string;
}

export interface TechnicianDetail {
  id: string;
  employee_code: string | null;
  status: TechnicianStatus;
  location_id: string | null;
  hire_date: string | null;
  user: { id: string; first_name: string; last_name: string; email: string; phone: string | null; name: string } | null;
  location: { id: string; name: string } | null;
  skills: TechnicianSkill[];
  availability: unknown[];
  performance: TechnicianPerformanceMetrics;
  currentAssignments: TechnicianCurrentAssignment[];
  expiringCertifications: TechnicianExpiringCertification[];
}

export interface TechnicianPerformance {
  technician_id: string;
  period: PerformancePeriod;
  total_completed: number;
  avg_completion_hours: number | null;
  first_time_fix_rate: number;
  active_orders: number;
  skills_count: number;
  expiring_certifications: { skill_name: string; expiry_date: string; days_remaining: number }[];
}

export interface CreateTechnicianPayload {
  user_id: string;
  employee_code?: string;
  location_id?: string;
}

export interface UpdateTechnicianPayload {
  status?: TechnicianStatus;
  location_id?: string;
  employee_code?: string;
}

export interface UpsertSkillPayload {
  skill_name: string;
  proficiency: SkillProficiency;
  certification_issuer?: string;
  certified_at?: string;
  certification_expires_at?: string;
}
