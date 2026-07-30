export type AppUserRole = 'admin' | 'fleet_manager' | 'maintenance_supervisor' | 'technician' | 'compliance_officer' | 'viewer';
export type AppUserStatus = 'active' | 'invited' | 'disabled';

export interface UserListItem {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: AppUserRole | null;
  created_at: string;
  status: AppUserStatus;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UserListResponse {
  data: UserListItem[];
  pagination: Pagination;
}

export interface UserListFilters {
  page?: number;
  limit?: number;
}
