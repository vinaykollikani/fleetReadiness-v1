export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended' | 'cancelled';
  settings: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  created_at: Date;
  subscription_status: string;
  plan: string | null;
}
