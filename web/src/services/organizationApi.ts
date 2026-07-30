import { request } from './api';
import type { OrganizationSummary } from '@/types/organization';

export const organizationApi = {
  me: (accessToken: string): Promise<OrganizationSummary> => request<OrganizationSummary>('/v1/organizations/me', { accessToken }),
};
