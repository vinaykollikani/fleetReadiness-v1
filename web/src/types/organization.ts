export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  subscription_status: string;
  plan: string | null;
}
