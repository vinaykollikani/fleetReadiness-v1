export type UserRole =
  | 'admin'
  | 'fleet_manager'
  | 'maintenance_supervisor'
  | 'technician'
  | 'compliance_officer'
  | 'viewer';

export interface AuthUser {
  id: string;
  organization_id: string;
  email: string;
  first_name: string;
  last_name: string;
  status: string;
  roles: UserRole[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
  /** Email is unique per-organization, so the slug is required to resolve the user. */
  organizationSlug: string;
}

export interface LoginResponse extends AuthTokens {
  user: AuthUser;
}

export interface SignupPayload {
  orgName: string;
  orgSlug?: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface OrganizationSummaryLite {
  id: string;
  name: string;
  slug: string;
}

export interface SignupResponse extends AuthTokens {
  user: AuthUser;
  organization: OrganizationSummaryLite;
}

export interface ApiErrorBody {
  error: string;
}
