import db from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { OrganizationSummary } from '../types/organization';

/** There's no billing/plan schema yet (Settings' Billing tab is Phase 2) — `status`
 * (active/suspended/cancelled) is the closest existing concept to a subscription
 * status, so it's surfaced as `subscription_status`; `plan` has no backing column
 * and is returned null until a real plans table exists. */
export async function getMyOrganization(organizationId: string): Promise<OrganizationSummary> {
  const org = await db('organizations').where({ id: organizationId }).first();
  if (!org) {
    throw new AppError('Organization not found', 404);
  }

  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    created_at: org.created_at,
    subscription_status: org.status,
    plan: null,
  };
}
